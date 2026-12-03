"""
Single entry point for text generation.

The provider is chosen by LLM_PROVIDER and nothing else is tried when it fails:
- "tunnel": a remote OpenAI-compatible /v1/chat/completions server hosting Qwen.
- "local":  a GGUF model loaded in-process with llama-cpp-python.

Errors are raised as LLMServiceError so callers can report them instead of
returning a placeholder text as if it were an answer.
"""

import json
import logging
import os
import re
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from src.config import settings

logger = logging.getLogger("ai_service.llm")

DEFAULT_SYSTEM_PROMPT = "Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam."

_THINK_BLOCK = re.compile(r"<think>.*?</think>", re.DOTALL)


class LLMServiceError(RuntimeError):
    """The configured LLM could not produce a completion."""


@dataclass
class LLMResult:
    text: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    finish_reason: str = ""

    @property
    def total_tokens(self) -> int:
        return self.prompt_tokens + self.completion_tokens


def strip_reasoning(text: str) -> str:
    """Removes Qwen <think> reasoning so only the final answer remains."""
    if not text:
        return ""
    cleaned = _THINK_BLOCK.sub("", text)
    # Templates that pre-open <think> make the model emit only the closing tag.
    if "</think>" in cleaned:
        cleaned = cleaned.rsplit("</think>", 1)[1]
    # An opening tag without its closing tag means the reasoning was cut off by max_tokens.
    if "<think>" in cleaned:
        cleaned = cleaned.split("<think>", 1)[0]
    return cleaned.strip()


def detect_thinking_need(question: str) -> bool:
    """
    Decides whether the question needs Qwen's thinking mode:
    penalty quantification, timber volume calculation, or multi-party disputes.
    """
    q_lower = (question or "").lower()
    patterns = [
        r"m3", r"m\^3", r"mét khối", r"met khoi",
        r"phạt bao nhiêu", r"khung hình phạt", r"mức phạt",
        r"truy cứu", r"hình sự", r"tiền phạt", r"vi phạm hành chính",
        r"tịch thu", r"khai thác trái phép", r"phá rừng",
        r"tranh chấp", r"khiếu nại", r"chồng lấn", r"sổ đỏ", r"lấn chiếm",
    ]
    return any(re.search(p, q_lower) for p in patterns)


def _build_messages(
    prompt: str,
    system_instruction: str,
    history: Optional[List[Dict[str, str]]],
) -> List[Dict[str, str]]:
    messages = [{"role": "system", "content": (system_instruction or DEFAULT_SYSTEM_PROMPT).strip()}]
    for item in history or []:
        role = "assistant" if item.get("role") == "assistant" else "user"
        content = str(item.get("content") or "").strip()
        if content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": prompt})
    return messages


class LLMService:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._local_llm = None
            cls._instance._local_lock = threading.Lock()
            cls._instance._last_success_at = None
            cls._instance._last_error = None
        return cls._instance

    # ------------------------------------------------------------
    # Setup
    # ------------------------------------------------------------
    def initialize(self) -> None:
        """Validates the configured provider. Raises LLMServiceError when it cannot be used."""
        provider = settings.LLM_PROVIDER
        if provider == "tunnel":
            url = self._chat_completions_url()
            logger.info("LLM provider: remote OpenAI-compatible server at %s (model %s)", url, settings.TUNNEL_MODEL_NAME)
            self._probe_remote()
        elif provider == "local":
            self._load_local_model()
        else:
            raise LLMServiceError(f"LLM_PROVIDER='{provider}' không hợp lệ. Chọn 'tunnel' hoặc 'local'.")

    def _chat_completions_url(self) -> str:
        raw_url = settings.TUNNEL_API_URL
        if not raw_url or not raw_url.startswith(("http://", "https://")):
            raise LLMServiceError(
                "LLM_PROVIDER=tunnel nhưng TUNNEL_API_URL chưa được cấu hình đúng. "
                "Đặt TUNNEL_API_URL tới máy chủ Qwen, ví dụ https://<server>/v1/chat/completions."
            )
        raw_url = raw_url.rstrip("/")
        if raw_url.endswith("/chat/completions"):
            return raw_url
        if raw_url.endswith("/v1"):
            return f"{raw_url}/chat/completions"
        return f"{raw_url}/v1/chat/completions"

    def _headers(self) -> Dict[str, str]:
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "ForestryLaw-AiEngine/1.0",
        }
        if settings.TUNNEL_API_KEY:
            headers["Authorization"] = f"Bearer {settings.TUNNEL_API_KEY}"
        return headers

    def _probe_remote(self) -> None:
        """Logs whether the remote server answers /v1/models. Startup continues either way."""
        models_url = self._chat_completions_url().rsplit("/chat/completions", 1)[0] + "/models"
        try:
            req = urllib.request.Request(models_url, headers=self._headers(), method="GET")
            with urllib.request.urlopen(req, timeout=5) as resp:
                body = json.loads(resp.read().decode("utf-8") or "{}")
            served = [m.get("id") for m in body.get("data", []) if isinstance(m, dict)]
            logger.info("LLM server reachable. Models served: %s", served or "unknown")
            if served and settings.TUNNEL_MODEL_NAME not in served:
                logger.warning(
                    "TUNNEL_MODEL_NAME='%s' is not in the served model list %s.",
                    settings.TUNNEL_MODEL_NAME, served,
                )
        except Exception as e:
            self._last_error = f"Probe {models_url} failed: {e}"
            logger.warning("LLM server not reachable at startup (%s). Requests will fail until it is up.", e)

    def _load_local_model(self) -> None:
        model_path = self._find_local_model_file()
        if not model_path:
            raise LLMServiceError(
                f"LLM_PROVIDER=local nhưng không tìm thấy file mô hình '{settings.LOCAL_MODEL_FILENAME}'. "
                "Đặt file .gguf vào ai-engine/models/ hoặc cấu hình LOCAL_MODEL_PATH."
            )
        try:
            from llama_cpp import Llama
        except ImportError as e:
            raise LLMServiceError("LLM_PROVIDER=local cần thư viện llama-cpp-python nhưng chưa được cài.") from e

        logger.info("Loading local GGUF model from %s ...", model_path)
        self._local_llm = Llama(
            model_path=model_path,
            n_threads=settings.LOCAL_MODEL_THREADS,
            n_ctx=settings.LOCAL_MODEL_CTX_SIZE,
            n_gpu_layers=settings.LOCAL_MODEL_GPU_LAYERS,
            verbose=False,
        )
        logger.info("Local GGUF model loaded.")

    def _find_local_model_file(self) -> Optional[str]:
        if settings.LOCAL_MODEL_PATH and os.path.exists(settings.LOCAL_MODEL_PATH):
            return settings.LOCAL_MODEL_PATH
        candidate_dirs = [
            Path("/app/models"),
            Path(__file__).resolve().parent.parent.parent / "models",
            Path(settings.MODEL_CACHE_DIR),
        ]
        target_name = settings.LOCAL_MODEL_FILENAME.lower()
        for cdir in candidate_dirs:
            if cdir.exists():
                for f in cdir.glob("*.gguf"):
                    if target_name in f.name.lower() or "qwen" in f.name.lower():
                        return str(f)
        try:
            from huggingface_hub import hf_hub_download
            logger.info("Downloading %s from %s ...", settings.LOCAL_MODEL_FILENAME, settings.LOCAL_MODEL_REPO)
            return hf_hub_download(
                repo_id=settings.LOCAL_MODEL_REPO,
                filename=settings.LOCAL_MODEL_FILENAME,
                cache_dir=settings.MODEL_CACHE_DIR,
            )
        except Exception as e:
            logger.warning("Could not download the local model from Hugging Face: %s", e)
        return None

    # ------------------------------------------------------------
    # Status
    # ------------------------------------------------------------
    @property
    def is_configured(self) -> bool:
        if settings.LLM_PROVIDER == "tunnel":
            return settings.TUNNEL_API_URL.startswith(("http://", "https://"))
        if settings.LLM_PROVIDER == "local":
            return self._local_llm is not None
        return False

    @property
    def health(self) -> Dict[str, Any]:
        return {
            "provider": settings.LLM_PROVIDER,
            "model": settings.ACTIVE_MODEL_NAME,
            "configured": self.is_configured,
            "last_success_at": self._last_success_at,
            "last_error": self._last_error,
        }

    # ------------------------------------------------------------
    # Generation
    # ------------------------------------------------------------
    def generate(
        self,
        prompt: str,
        system_instruction: str = "",
        *,
        history: Optional[List[Dict[str, str]]] = None,
        enable_thinking: bool = False,
        temperature: float = 0.2,
        max_tokens: Optional[int] = None,
        role: str = "synthesis",
    ) -> LLMResult:
        """
        Generates one completion with the configured provider.
        Returns the answer with <think> reasoning removed; the text may be empty
        when the model spent all max_tokens on reasoning (see finish_reason).
        Raises LLMServiceError on any provider failure.
        """
        messages = _build_messages(prompt, system_instruction, history)
        limit = max_tokens or settings.LLM_MAX_TOKENS
        started = time.time()
        try:
            if settings.LLM_PROVIDER == "tunnel":
                result = self._generate_remote(messages, enable_thinking, temperature, limit)
            elif settings.LLM_PROVIDER == "local":
                result = self._generate_local(messages, enable_thinking, temperature, limit)
            else:
                raise LLMServiceError(f"LLM_PROVIDER='{settings.LLM_PROVIDER}' không hợp lệ.")
        except LLMServiceError as e:
            self._last_error = str(e)
            logger.error("LLM %s call failed: %s", role, e)
            raise

        self._last_success_at = datetime.now(timezone.utc).isoformat()
        self._last_error = None
        logger.info(
            "LLM %s: %.2fs, %d prompt + %d completion tokens, finish_reason=%s, %d chars",
            role, time.time() - started, result.prompt_tokens, result.completion_tokens,
            result.finish_reason or "-", len(result.text),
        )
        return result

    def _generate_remote(
        self,
        messages: List[Dict[str, str]],
        enable_thinking: bool,
        temperature: float,
        max_tokens: int,
    ) -> LLMResult:
        url = self._chat_completions_url()
        payload: Dict[str, Any] = {
            "model": settings.TUNNEL_MODEL_NAME,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if settings.TUNNEL_SEND_THINKING_FLAG:
            payload["chat_template_kwargs"] = {"enable_thinking": bool(enable_thinking)}

        req = urllib.request.Request(
            url,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers=self._headers(),
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=settings.TUNNEL_TIMEOUT) as response:
                raw_body = response.read().decode("utf-8")
        except urllib.error.HTTPError as he:
            body = he.read().decode("utf-8", errors="replace")[:500]
            raise LLMServiceError(f"Máy chủ LLM trả về HTTP {he.code}: {body}") from he
        except urllib.error.URLError as ue:
            raise LLMServiceError(f"Không kết nối được máy chủ LLM tại {url}: {ue.reason}") from ue
        except TimeoutError as te:
            raise LLMServiceError(f"Máy chủ LLM không phản hồi trong {settings.TUNNEL_TIMEOUT} giây.") from te

        try:
            data = json.loads(raw_body)
            choice = data["choices"][0]
        except (ValueError, KeyError, IndexError, TypeError) as e:
            raise LLMServiceError(f"Phản hồi của máy chủ LLM không đúng định dạng OpenAI: {raw_body[:300]}") from e

        message = choice.get("message") or {}
        # With a reasoning parser, vLLM puts the thinking in reasoning_content and the answer in content.
        content = str(message.get("content") or choice.get("text") or "")
        usage = data.get("usage") or {}
        return LLMResult(
            text=strip_reasoning(content),
            model=str(data.get("model") or settings.TUNNEL_MODEL_NAME),
            prompt_tokens=int(usage.get("prompt_tokens") or 0),
            completion_tokens=int(usage.get("completion_tokens") or 0),
            finish_reason=str(choice.get("finish_reason") or ""),
        )

    def _generate_local(
        self,
        messages: List[Dict[str, str]],
        enable_thinking: bool,
        temperature: float,
        max_tokens: int,
    ) -> LLMResult:
        if self._local_llm is None:
            raise LLMServiceError("Mô hình GGUF cục bộ chưa được nạp.")

        prompt = "".join(f"<|im_start|>{m['role']}\n{m['content']}<|im_end|>\n" for m in messages)
        prompt += "<|im_start|>assistant\n"
        if not enable_thinking:
            # Qwen3 chat template: an empty think block switches thinking off.
            prompt += "<think>\n\n</think>\n\n"

        try:
            with self._local_lock:
                response = self._local_llm(
                    prompt,
                    max_tokens=max_tokens,
                    temperature=temperature,
                    stop=["<|im_end|>", "<|endoftext|>"],
                    echo=False,
                )
        except Exception as e:
            raise LLMServiceError(f"Suy luận với mô hình cục bộ thất bại: {e}") from e

        choice = response["choices"][0]
        usage = response.get("usage") or {}
        return LLMResult(
            text=strip_reasoning(str(choice.get("text") or "")),
            model=settings.LOCAL_MODEL_NAME,
            prompt_tokens=int(usage.get("prompt_tokens") or 0),
            completion_tokens=int(usage.get("completion_tokens") or 0),
            finish_reason=str(choice.get("finish_reason") or ""),
        )


llm_service = LLMService()

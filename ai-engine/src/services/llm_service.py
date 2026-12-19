"""Single entry point for text generation."""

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
from typing import Any, Callable, Dict, List, Optional

from src.config import settings

logger = logging.getLogger("ai_service.llm")

DEFAULT_SYSTEM_PROMPT = "Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam."

_THINK_BLOCK = re.compile(r"<think>.*?</think>", re.DOTALL)

# Phần suy luận bị cắt giữa dòng (hết max_tokens trước khi mô hình đóng </think>) lọt ra dưới
# dạng văn bản thường, mở đầu bằng một tiêu đề như "Thinking Process:". Nhận ra để không đưa
# cho người dùng.
_LEAKED_REASONING_HEAD = re.compile(
    r"^\s*[*#>\s]*"
    r"(?:thinking process|thought process|chain of thought|reasoning|analysis|"
    r"quá trình suy luận|quá trình suy nghĩ|suy luận|suy nghĩ)"
    r"[*\s]*:",
    re.IGNORECASE,
)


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
    if "</think>" in cleaned:
        cleaned = cleaned.rsplit("</think>", 1)[1]
    if "<think>" in cleaned:
        cleaned = cleaned.split("<think>", 1)[0]
    return cleaned.strip()


class ReasoningFilter:
    """Lọc khối <think>…</think> khỏi luồng token theo trạng thái."""

    def __init__(self) -> None:
        self._buffer = ""
        self._inside = False
        self._started = False

    def feed(self, chunk: str) -> str:
        self._buffer += chunk
        out = []
        while self._buffer:
            if self._inside:
                end = self._buffer.find("</think>")
                if end < 0:
                    self._buffer = self._buffer[-len("</think>"):]
                    break
                self._buffer = self._buffer[end + len("</think>"):]
                self._inside = False
                continue
            start = self._buffer.find("<think>")
            if start >= 0:
                out.append(self._buffer[:start])
                self._buffer = self._buffer[start + len("<think>"):]
                self._inside = True
                continue
            keep = _partial_tag_suffix(self._buffer, "<think>")
            out.append(self._buffer[: len(self._buffer) - keep])
            self._buffer = self._buffer[len(self._buffer) - keep:]
            break
        text = "".join(out)
        if not self._started:
            text = text.lstrip()
            self._started = bool(text)
        return text

    def flush(self) -> str:
        rest = "" if self._inside else self._buffer
        self._buffer = ""
        return rest if self._started else rest.lstrip()


def _partial_tag_suffix(text: str, tag: str) -> int:
    for size in range(min(len(tag) - 1, len(text)), 0, -1):
        if text.endswith(tag[:size]):
            return size
    return 0


def iter_sse_data(lines) -> Any:
    """Duyệt các payload `data:` của luồng SSE kiểu OpenAI, dừng ở [DONE]."""
    for raw in lines:
        line = raw.decode("utf-8", errors="replace") if isinstance(raw, bytes) else raw
        line = line.strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if data == "[DONE]":
            return
        try:
            yield json.loads(data)
        except ValueError:
            logger.warning("Bỏ qua dòng SSE không phải JSON: %r", data[:200])


def looks_like_leaked_reasoning(text: str) -> bool:
    """Câu trả lời thực chất là phần suy luận thô bị cắt dở, không có </think> để tách."""
    if not text:
        return False
    return "</think>" not in text and bool(_LEAKED_REASONING_HEAD.match(text))


def detect_thinking_need(question: str) -> bool:
    """Decides whether the question needs Qwen's thinking mode: penalty quantification, timber volume calculation, or multi-party disputes."""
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
        """Generates one completion with the configured provider."""
        messages = _build_messages(prompt, system_instruction, history)
        limit = max_tokens or settings.LLM_MAX_TOKENS
        # Chế độ suy luận chỉ được bật khi cấu hình cho phép (xem LLM_ENABLE_THINKING).
        thinking = bool(enable_thinking) and settings.LLM_ENABLE_THINKING
        if enable_thinking and not thinking:
            logger.debug("LLM %s: bỏ qua chế độ suy luận vì LLM_ENABLE_THINKING=false.", role)
        started = time.time()
        try:
            result = self._complete(messages, thinking, temperature, limit)
            if thinking and looks_like_leaked_reasoning(result.text):
                # Suy luận bị cắt trước khi có </think>: sinh lại một lần, không bật suy luận,
                # để người dùng nhận câu trả lời chứ không phải nháp suy luận của mô hình.
                logger.warning(
                    "LLM %s trả về phần suy luận thô (finish_reason=%s, %d ký tự); "
                    "sinh lại với chế độ suy luận tắt.",
                    role, result.finish_reason or "-", len(result.text),
                )
                result = self._complete(messages, False, temperature, limit)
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

    def generate_stream(
        self,
        prompt: str,
        on_token: Callable[[str], None],
        system_instruction: str = "",
        *,
        on_reset: Optional[Callable[[], None]] = None,
        history: Optional[List[Dict[str, str]]] = None,
        enable_thinking: bool = False,
        temperature: float = 0.2,
        max_tokens: Optional[int] = None,
        role: str = "synthesis",
    ) -> LLMResult:
        """Như generate nhưng đẩy từng đoạn câu trả lời qua on_token."""
        if settings.LLM_PROVIDER != "tunnel":
            result = self.generate(
                prompt, system_instruction, history=history, enable_thinking=enable_thinking,
                temperature=temperature, max_tokens=max_tokens, role=role,
            )
            if result.text:
                on_token(result.text)
            return result

        messages = _build_messages(prompt, system_instruction, history)
        limit = max_tokens or settings.LLM_MAX_TOKENS
        thinking = bool(enable_thinking) and settings.LLM_ENABLE_THINKING
        started = time.time()
        try:
            result = self._stream_remote(messages, thinking, temperature, limit, on_token)
            if thinking and looks_like_leaked_reasoning(result.text):
                logger.warning("LLM %s stream trả về suy luận thô; sinh lại với suy luận tắt.", role)
                if on_reset:
                    on_reset()
                result = self._stream_remote(messages, False, temperature, limit, on_token)
        except LLMServiceError as e:
            self._last_error = str(e)
            logger.error("LLM %s stream failed: %s", role, e)
            raise

        self._last_success_at = datetime.now(timezone.utc).isoformat()
        self._last_error = None
        logger.info(
            "LLM %s (stream): %.2fs, %d prompt + %d completion tokens, finish_reason=%s, %d chars",
            role, time.time() - started, result.prompt_tokens, result.completion_tokens,
            result.finish_reason or "-", len(result.text),
        )
        return result

    def _stream_remote(
        self,
        messages: List[Dict[str, str]],
        enable_thinking: bool,
        temperature: float,
        max_tokens: int,
        on_token: Callable[[str], None],
    ) -> LLMResult:
        url = self._chat_completions_url()
        payload: Dict[str, Any] = {
            "model": settings.TUNNEL_MODEL_NAME,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
            "stream_options": {"include_usage": True},
        }
        if settings.TUNNEL_SEND_THINKING_FLAG:
            payload["chat_template_kwargs"] = {"enable_thinking": bool(enable_thinking)}
        headers = {**self._headers(), "Accept": "text/event-stream"}
        req = urllib.request.Request(
            url, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"), headers=headers, method="POST",
        )

        raw_parts: List[str] = []
        visible = ReasoningFilter()
        model, finish_reason = settings.TUNNEL_MODEL_NAME, ""
        prompt_tokens = completion_tokens = 0
        try:
            with urllib.request.urlopen(req, timeout=settings.TUNNEL_TIMEOUT) as response:
                for chunk in iter_sse_data(response):
                    model = str(chunk.get("model") or model)
                    usage = chunk.get("usage") or {}
                    if usage:
                        prompt_tokens = int(usage.get("prompt_tokens") or 0)
                        completion_tokens = int(usage.get("completion_tokens") or 0)
                    for choice in chunk.get("choices") or []:
                        delta = (choice.get("delta") or {}).get("content") or ""
                        if delta:
                            raw_parts.append(delta)
                            text = visible.feed(delta)
                            if text:
                                on_token(text)
                        finish_reason = str(choice.get("finish_reason") or finish_reason)
        except urllib.error.HTTPError as he:
            body = he.read().decode("utf-8", errors="replace")[:500]
            raise LLMServiceError(f"Máy chủ LLM trả về HTTP {he.code}: {body}") from he
        except urllib.error.URLError as ue:
            raise LLMServiceError(f"Không kết nối được máy chủ LLM tại {url}: {ue.reason}") from ue
        except TimeoutError as te:
            raise LLMServiceError(f"Máy chủ LLM không phản hồi trong {settings.TUNNEL_TIMEOUT} giây.") from te

        tail = visible.flush()
        if tail:
            on_token(tail)
        return LLMResult(
            text=strip_reasoning("".join(raw_parts)),
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            finish_reason=finish_reason,
        )

    def _complete(
        self,
        messages: List[Dict[str, str]],
        enable_thinking: bool,
        temperature: float,
        max_tokens: int,
    ) -> LLMResult:
        """Một lần gọi tới provider đang cấu hình."""
        if settings.LLM_PROVIDER == "tunnel":
            return self._generate_remote(messages, enable_thinking, temperature, max_tokens)
        if settings.LLM_PROVIDER == "local":
            return self._generate_local(messages, enable_thinking, temperature, max_tokens)
        raise LLMServiceError(f"LLM_PROVIDER='{settings.LLM_PROVIDER}' không hợp lệ.")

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

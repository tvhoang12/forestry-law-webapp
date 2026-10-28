import json
import logging
import os
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional, Dict, Any, List

from src.config import settings

logger = logging.getLogger("ai_service.llm")

class LocalQwenService:
    _instance = None
    _llm = None
    _loading = False
    _ready_event = threading.Event()
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(LocalQwenService, cls).__new__(cls)
        return cls._instance

    def _get_normalized_tunnel_url(self) -> str:
        """Ensures the tunnel URL points to /v1/chat/completions."""
        raw_url = (settings.TUNNEL_API_URL or "").strip()
        if not raw_url:
            raise ValueError(
                "Biến môi trường TUNNEL_API_URL chưa được thiết lập trong .env. "
                "Vui lòng cấu hình TUNNEL_API_URL=<đường_dẫn_api> vào file .env."
            )

        if raw_url.endswith("/chat/completions"):
            return raw_url
        if raw_url.endswith("/v1"):
            return f"{raw_url}/chat/completions"
        return f"{raw_url.rstrip('/')}/v1/chat/completions"

    def initialize_async(self):
        """Starts model loading in a background thread or sets up remote tunnel."""
        with self._lock:
            if settings.LLM_PROVIDER.lower() == "tunnel":
                try:
                    url = self._get_normalized_tunnel_url()
                    logger.info(
                        f"🚀 [LLMService] Running in TUNNEL mode: OpenAI-compatible API at {url} "
                        f"(Model: {settings.ACTIVE_MODEL_NAME})"
                    )
                except ValueError as err:
                    logger.warning(
                        f"⚠️ [LLMService] Chế độ 'tunnel' được cấu hình nhưng: {err}"
                    )
                self._ready_event.set()
                return

            if self._llm is not None or self._loading:
                return
            self._loading = True

        thread = threading.Thread(target=self._load_worker, daemon=True, name="QwenModelLoaderThread")
        thread.start()

    def _find_model_file(self) -> Optional[str]:
        """Resolves the GGUF model file path from local files or Hugging Face cache."""
        # 1. Check direct configured path
        if settings.LOCAL_MODEL_PATH and os.path.exists(settings.LOCAL_MODEL_PATH):
            return settings.LOCAL_MODEL_PATH

        # 2. Check candidate local directories
        candidate_dirs = [
            Path("/app/models"),
            Path(__file__).resolve().parent.parent.parent / "models",
            Path(settings.MODEL_CACHE_DIR),
        ]

        target_name = settings.LOCAL_MODEL_FILENAME.lower()
        for cdir in candidate_dirs:
            if cdir.exists():
                all_ggufs = list(cdir.glob("*.gguf"))
                for f in all_ggufs:
                    if target_name in f.name.lower() or "qwen" in f.name.lower():
                        return str(f)
                if all_ggufs:
                    return str(all_ggufs[0])

        # 3. Try downloading/resolving from Hugging Face Hub if internet is available
        try:
            from huggingface_hub import hf_hub_download
            candidate_filenames = [
                settings.LOCAL_MODEL_FILENAME,
                "Qwen3-4B-Q4_K_M.gguf",
                "Qwen2.5-3B-Instruct-Q4_K_M.gguf",
            ]
            unique_candidates = list(dict.fromkeys(candidate_filenames))

            for fname in unique_candidates:
                try:
                    logger.info(f"⏳ Downloading/Resolving {fname} from {settings.LOCAL_MODEL_REPO}...")
                    model_path = hf_hub_download(
                        repo_id=settings.LOCAL_MODEL_REPO,
                        filename=fname,
                        cache_dir=settings.MODEL_CACHE_DIR,
                    )
                    if model_path and os.path.exists(model_path):
                        return model_path
                except Exception as ex:
                    logger.warning(f"Candidate {fname} not found in {settings.LOCAL_MODEL_REPO}: {ex}")
                    continue
        except Exception as e:
            logger.warning(f"Could not auto-download model from Hugging Face: {e}")

        return None

    def _load_worker(self):
        try:
            logger.info(f"⏳ [LocalQwen] Initializing in-process Local Qwen Model ({settings.LOCAL_MODEL_NAME})...")
            model_path = self._find_model_file()

            if not model_path or not os.path.exists(model_path):
                logger.warning(
                    f"⚠️ [LocalQwen] Model file '{settings.LOCAL_MODEL_FILENAME}' not found in candidate paths. "
                    f"Place your .gguf file into 'ai-engine/models/' or configure LOCAL_MODEL_PATH."
                )
                self._ready_event.set()
                return

            try:
                from llama_cpp import Llama
                self._llm = Llama(
                    model_path=model_path,
                    n_threads=settings.LOCAL_MODEL_THREADS,
                    n_ctx=settings.LOCAL_MODEL_CTX_SIZE,
                    verbose=False,
                )
                self._ready_event.set()
                logger.info(f"✅ [LocalQwen] Successfully loaded in-process Qwen model from {model_path}!")
            except ImportError:
                logger.warning("⚠️ [LocalQwen] 'llama-cpp-python' library not installed in this environment.")
                self._ready_event.set()
        except Exception as e:
            logger.error(f"❌ [LocalQwen] Failed to load local Qwen model: {e}")
            self._ready_event.set()
        finally:
            self._loading = False

    def initialize(self):
        """Synchronously load or wait for model to be loaded."""
        if settings.LLM_PROVIDER.lower() == "tunnel":
            self._ready_event.set()
            return
        if self._llm is None and not self._loading:
            self.initialize_async()
        self._ready_event.wait(timeout=180)

    @property
    def is_ready(self) -> bool:
        if settings.LLM_PROVIDER.lower() == "tunnel":
            return bool((settings.TUNNEL_API_URL or "").strip())
        return self._llm is not None

    def detect_thinking_need(self, question: str) -> bool:
        """
        Determines whether the question requires deep Chain-of-Thought (Thinking Mode).
        Triggers:
        - Fine / Administrative penalty quantification vs criminal liability
        - Timber volume calculation (m3, mét khối)
        - Multi-party land dispute resolution
        """
        q_lower = question.lower()

        # Keywords for quantification / penalty calculation
        calc_patterns = [
            r"m3", r"m\^3", r"mét khối", r"met khoi",
            r"phạt bao nhiêu", r"khung hình phạt", r"mức phạt",
            r"truy cứu", r"hình sự", r"tiền phạt", r"vi phạm hành chính",
            r"tịch thu", r"khai thác trái phép", r"phá rừng"
        ]
        for pattern in calc_patterns:
            if re.search(pattern, q_lower):
                return True

        # Complex multi-party disputes
        dispute_patterns = [
            r"tranh chấp", r"khiếu nại", r"chồng lấn", r"sổ đỏ", r"lấn chiếm"
        ]
        for pattern in dispute_patterns:
            if re.search(pattern, q_lower):
                return True

        return False

    def _generate_tunnel(
        self,
        prompt: str,
        system_instruction: str = "",
        enable_thinking: Optional[bool] = None,
        temperature: float = 0.2,
        max_tokens: int = 2048,
        role: str = "synthesis"
    ) -> str:
        """
        Calls remote OpenAI-compatible /v1/chat/completions endpoint hosted via Cloudflare Tunnel.
        """
        try:
            url = self._get_normalized_tunnel_url()
        except ValueError as err:
            logger.error(f"❌ [Tunnel LLM Configuration Error]: {err}")
            return (
                f"[Lỗi Cấu Hình AI]: Chưa cấu hình TUNNEL_API_URL trong file .env!\n\n"
                f"Vui lòng mở file `.env` và cập nhật đường dẫn API từ Google Colab hoặc Cloudflare Tunnel "
                f"vào biến `TUNNEL_API_URL` (ví dụ: `TUNNEL_API_URL=https://<tên-tunnel>.trycloudflare.com/v1/chat/completions`)."
            )

        model_name = settings.TUNNEL_MODEL_NAME

        if enable_thinking is None:
            enable_thinking = self.detect_thinking_need(prompt)

        # Build standard OpenAI messages array
        messages = []
        sys_msg = (
            system_instruction.strip()
            if system_instruction
            else "Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam."
        )
        messages.append({"role": "system", "content": sys_msg})
        messages.append({"role": "user", "content": prompt})

        current_temp = temperature if enable_thinking else max(0.1, temperature)

        payload = {
            "model": model_name,
            "messages": messages,
            "temperature": current_temp,
            "max_tokens": max_tokens,
        }

        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "ForestryLaw-AiEngine/1.0"
        }
        if settings.TUNNEL_API_KEY:
            headers["Authorization"] = f"Bearer {settings.TUNNEL_API_KEY}"

        logger.info(
            f"🌐 [Tunnel LLM] Sending {role} request to {url} "
            f"(Model: {model_name}, temp={current_temp}, max_tokens={max_tokens})..."
        )

        start_time = time.time()
        try:
            req_data = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(url, data=req_data, headers=headers, method="POST")

            with urllib.request.urlopen(req, timeout=settings.TUNNEL_TIMEOUT) as response:
                resp_bytes = response.read()
                elapsed = time.time() - start_time

            resp_json = json.loads(resp_bytes.decode("utf-8"))
            raw_text = ""
            finish_reason = ""

            choices = resp_json.get("choices", [])
            if choices:
                choice = choices[0]
                finish_reason = str(choice.get("finish_reason") or "")
                msg = choice.get("message", {})
                if isinstance(msg, dict):
                    content = str(msg.get("content") or "").strip()
                    reasoning = str(msg.get("reasoning_content") or msg.get("reasoning") or "").strip()

                    if content:
                        raw_text = content
                        if enable_thinking and reasoning:
                            raw_text = f"<think>\n{reasoning}\n</think>\n\n{content}"
                    elif reasoning:
                        # Model generated its answer or entire reasoning in reasoning_content
                        logger.info(
                            f"💡 [Tunnel LLM] Recovered response from 'reasoning_content' ({len(reasoning)} chars)."
                        )
                        raw_text = reasoning
                    elif "text" in msg and msg.get("text"):
                        raw_text = str(msg.get("text")).strip()

                if not raw_text and "text" in choice:
                    raw_text = str(choice.get("text") or "").strip()
                if not raw_text and "delta" in choice:
                    delta = choice.get("delta", {})
                    raw_text = str(delta.get("content") or delta.get("reasoning_content") or "").strip()
            elif "response" in resp_json:
                raw_text = str(resp_json.get("response") or "").strip()
            elif "text" in resp_json:
                raw_text = str(resp_json.get("text") or "").strip()

            raw_text = raw_text.strip()
            logger.info(
                f"✅ [Tunnel LLM] Received response in {elapsed:.2f}s ({len(raw_text)} chars) for {role}."
            )

            # If empty after parsing, log the raw payload for diagnosis
            if not raw_text:
                raw_snippet = json.dumps(choices[0] if choices else resp_json, ensure_ascii=False)[:300]
                logger.warning(
                    f"⚠️ [Tunnel LLM] Zero chars extracted from choice! finish_reason='{finish_reason}'. Snippet: {raw_snippet}"
                )

            # Filter out <think> tags if non-thinking mode is desired
            if not enable_thinking and raw_text:
                cleaned_text = re.sub(r'<think>.*?</think>', '', raw_text, flags=re.DOTALL).strip()
                if cleaned_text:
                    return cleaned_text
                # If removing <think> left nothing (entire answer was inside <think>), unwrap it
                unwrapped = re.sub(r'</?think>', '', raw_text).strip()
                if unwrapped:
                    return unwrapped

            return raw_text if raw_text else "[Không có phản hồi từ mô hình trên Colab]"

        except urllib.error.HTTPError as he:
            err_body = he.read().decode("utf-8", errors="replace")
            logger.error(f"❌ [Tunnel LLM] HTTP Error {he.code}: {err_body}")
            return (
                f"[Lỗi LLM Tunnel - HTTP {he.code}]: Google Colab / Cloudflare Tunnel trả về lỗi: {err_body}. "
                f"Vui lòng kiểm tra tiến trình host mô hình trên Colab."
            )
        except urllib.error.URLError as ue:
            logger.error(f"❌ [Tunnel LLM] URL Connection Error: {ue.reason}")
            return (
                f"[Lỗi LLM Tunnel - Kết nối]: Không thể kết nối tới Cloudflare Tunnel tại '{url}'. "
                f"Chi tiết: {ue.reason}. Vui lòng kiểm tra xem Cloudflare Tunnel và Google Colab có đang chạy không."
            )
        except Exception as e:
            logger.error(f"❌ [Tunnel LLM] Unexpected Error: {e}")
            return f"[Lỗi LLM Tunnel]: Xử lý yêu cầu thất bại: {e}"

    def _generate_local(
        self,
        prompt: str,
        system_instruction: str = "",
        enable_thinking: Optional[bool] = None,
        temperature: float = 0.2,
        max_tokens: int = 2048,
        role: str = "synthesis"
    ) -> str:
        """
        In-process inference using local Qwen GGUF model via ChatML prompt format.
        """
        if not self.is_ready:
            self.initialize()

        if enable_thinking is None:
            enable_thinking = self.detect_thinking_need(prompt)

        # Build ChatML Prompt
        formatted_prompt = (
            f"<|im_start|>system\n{system_instruction or 'Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam.'}<|im_end|>\n"
            f"<|im_start|>user\n{prompt}<|im_end|>\n<|im_start|>assistant\n"
        )

        if self._llm is not None:
            try:
                current_temp = temperature if enable_thinking else max(0.1, temperature)
                safe_max_tokens = max_tokens
                try:
                    prompt_token_count = len(self._llm.tokenize(formatted_prompt.encode("utf-8")))
                    available = settings.LOCAL_MODEL_CTX_SIZE - prompt_token_count - 32
                    if available > 0:
                        safe_max_tokens = min(max_tokens, available)
                except Exception:
                    pass

                response = self._llm(
                    formatted_prompt,
                    max_tokens=safe_max_tokens,
                    temperature=current_temp,
                    stop=["<|im_end|>", "<|endoftext|>"],
                    echo=False
                )
                raw_text = response["choices"][0]["text"].strip()

                if not enable_thinking:
                    cleaned_text = re.sub(r'<think>.*?</think>', '', raw_text, flags=re.DOTALL).strip()
                    if cleaned_text:
                        return cleaned_text
                return raw_text
            except Exception as e:
                logger.error(f"Local Qwen inference error: {e}")
                return f"[Lỗi Lõi Local Qwen]: Không thể thực hiện suy luận cục bộ: {e}"

        logger.warning("Local Qwen model weights not ready. Returning structured legal baseline response.")
        return (
            f"[Local Qwen Model]: Đang khởi tạo mô hình cục bộ '{settings.LOCAL_MODEL_NAME}'.\n\n"
            f"Vui lòng đảm bảo file model '{settings.LOCAL_MODEL_FILENAME}' được đặt tại thư mục ai-engine/models/."
        )

    def generate(
        self,
        prompt: str,
        system_instruction: str = "",
        enable_thinking: Optional[bool] = None,
        temperature: float = 0.2,
        max_tokens: int = 2048,
        role: str = "synthesis"
    ) -> str:
        """
        Dispatches inference to Tunnel OpenAI API or Local GGUF based on settings.LLM_PROVIDER.
        """
        if settings.LLM_PROVIDER.lower() == "tunnel":
            return self._generate_tunnel(
                prompt=prompt,
                system_instruction=system_instruction,
                enable_thinking=enable_thinking,
                temperature=temperature,
                max_tokens=max_tokens,
                role=role
            )
        return self._generate_local(
            prompt=prompt,
            system_instruction=system_instruction,
            enable_thinking=enable_thinking,
            temperature=temperature,
            max_tokens=max_tokens,
            role=role
        )

local_qwen_service = LocalQwenService()
llm_service = local_qwen_service
LLMService = LocalQwenService

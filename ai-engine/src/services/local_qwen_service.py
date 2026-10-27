import logging
import os
import re
import threading
from pathlib import Path
from typing import Optional, Dict, Any, List

from src.config import settings

logger = logging.getLogger("ai_service.local_qwen")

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

    def initialize_async(self):
        """Starts model loading in a background thread so server starts instantly."""
        with self._lock:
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
            # Deduplicate while preserving order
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
        if self._llm is None and not self._loading:
            self.initialize_async()
        self._ready_event.wait(timeout=180)

    @property
    def is_ready(self) -> bool:
        return self._llm is not None

    def detect_thinking_need(self, question: str) -> bool:
        """
        Determines whether the question requires deep Chain-of-Thought (Thinking Mode).
        10% - 15% complex scenario triggers:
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
        In-process inference using local Qwen GGUF model via ChatML prompt format.
        """
        if not self.is_ready:
            self.initialize()

        # Auto-detect thinking mode if not explicitly set
        if enable_thinking is None:
            enable_thinking = self.detect_thinking_need(prompt)

        # Build ChatML Prompt
        formatted_prompt = f"<|im_start|>system\n{system_instruction or 'Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam.'}<|im_end|>\n<|im_start|>user\n{prompt}<|im_end|>\n<|im_start|>assistant\n"

        if self._llm is not None:
            try:
                # If thinking is disabled, adjust temperature slightly lower for deterministic direct answers
                current_temp = temperature if enable_thinking else max(0.1, temperature)
                
                # Context buffer protection: clamp max_tokens to fit within n_ctx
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

                # Filter out <think> tags if non-thinking mode is desired
                if not enable_thinking:
                    cleaned_text = re.sub(r'<think>.*?</think>', '', raw_text, flags=re.DOTALL).strip()
                    if cleaned_text:
                        return cleaned_text
                return raw_text
            except Exception as e:
                logger.error(f"Local Qwen inference error: {e}")
                return f"[Lỗi Lõi Local Qwen]: Không thể thực hiện suy luận cục bộ: {e}"

        # Resilient local baseline when weights file is being downloaded / mounted
        logger.warning("Local Qwen model weights not ready. Returning structured legal baseline response.")
        return (
            f"[Local Qwen Model]: Đang khởi tạo mô hình cục bộ '{settings.LOCAL_MODEL_NAME}'.\n\n"
            f"Vui lòng đảm bảo file model '{settings.LOCAL_MODEL_FILENAME}' được đặt tại thư mục ai-engine/models/."
        )

local_qwen_service = LocalQwenService()

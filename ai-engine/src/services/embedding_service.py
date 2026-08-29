import logging
import threading
import gc
from typing import List, Optional
from sentence_transformers import SentenceTransformer
from src.config import settings

# Optimize PyTorch CPU memory footprint and thread allocations
try:
    import torch
    torch.set_num_threads(2)
    torch.set_num_interop_threads(1)
    torch.set_grad_enabled(False)
except Exception:
    pass

logger = logging.getLogger("ai_service.embedding")

class EmbeddingService:
    _instance = None
    _model: Optional[SentenceTransformer] = None
    _loading: bool = False
    _ready_event = threading.Event()
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(EmbeddingService, cls).__new__(cls)
        return cls._instance

    def initialize_async(self):
        """Starts model loading in a background thread to prevent blocking server startup."""
        with self._lock:
            if self._model is not None or self._loading:
                return
            self._loading = True

        thread = threading.Thread(target=self._load_worker, daemon=True, name="ModelLoaderThread")
        thread.start()

    def _load_worker(self):
        try:
            logger.info(f"⏳ [Background] Loading SentenceTransformer model: {settings.MODEL_NAME}...")
            model = SentenceTransformer(
                settings.MODEL_NAME,
                cache_folder=settings.MODEL_CACHE_DIR,
                device="cpu"
            )
            if hasattr(model, "eval"):
                model.eval()
            self._model = model
            self._ready_event.set()
            gc.collect()
            logger.info("✅ [Background] SentenceTransformer model loaded successfully (RAM optimized)!")
        except Exception as e:
            logger.error(f"❌ [Background] Failed to load model: {e}")
        finally:
            self._loading = False

    def initialize(self):
        """Synchronously load or wait for model to be loaded."""
        if self._model is None and not self._loading:
            self.initialize_async()
        self._ready_event.wait(timeout=120)

    @property
    def is_ready(self) -> bool:
        return self._model is not None and self._ready_event.is_set()

    @property
    def is_loading(self) -> bool:
        return self._loading

    def encode(self, text: str) -> List[float]:
        """Generates embedding vector for a single text."""
        if not self.is_ready:
            self.initialize()
        if self._model is None:
            raise RuntimeError("Embedding model is not ready yet. Please try again in a few seconds.")
        vector = self._model.encode(text, normalize_embeddings=True)
        return vector.tolist()

    def encode_batch(self, texts: List[str]) -> List[List[float]]:
        """Generates embedding vectors for a batch of texts."""
        if not self.is_ready:
            self.initialize()
        if self._model is None:
            raise RuntimeError("Embedding model is not ready yet. Please try again in a few seconds.")
        vectors = self._model.encode(texts, normalize_embeddings=True, batch_size=32)
        return vectors.tolist()

embedding_service = EmbeddingService()


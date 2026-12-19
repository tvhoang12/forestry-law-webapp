import os
from pathlib import Path
from dotenv import load_dotenv
from src.services.hybrid_ranker import (
    DEFAULT_DENSE_CANDIDATES,
    DEFAULT_DOCUMENT_ID,
    DEFAULT_LEXICAL_CANDIDATES,
    DEFAULT_MIN_LEXICAL_COVERAGE,
    DEFAULT_MIN_SIMILARITY,
    DEFAULT_RRF_K,
    DEFAULT_TOP_K_FREE,
    DEFAULT_TOP_K_PAID,
)

base_dir = Path(__file__).resolve().parent.parent
env_paths = [
    base_dir / ".env",
    base_dir.parent / ".env",
    base_dir.parent / "backend" / ".env",
    Path("/app/.env"),
]

for p in env_paths:
    if p.exists():
        load_dotenv(dotenv_path=p)


def _env_bool(name: str, default: str) -> bool:
    return os.getenv(name, default).strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int, minimum: int, maximum: int) -> int:
    value = int(os.getenv(name, str(default)))
    if not minimum <= value <= maximum:
        raise ValueError(f"{name}={value} nằm ngoài khoảng [{minimum}, {maximum}].")
    return value


def _env_float(name: str, default: float, minimum: float, maximum: float) -> float:
    value = float(os.getenv(name, str(default)))
    if not minimum <= value <= maximum:
        raise ValueError(f"{name}={value} nằm ngoài khoảng [{minimum}, {maximum}].")
    return value


class Settings:
    PORT: int = int(os.getenv("PORT", "8000"))
    HOST: str = os.getenv("HOST", "0.0.0.0")

    MODEL_NAME: str = os.environ["EMBEDDING_MODEL_NAME"]
    MODEL_CACHE_DIR: str = os.getenv("HF_HOME", "/root/.cache/huggingface")

    MILVUS_URI: str = os.environ["MILVUS_URL"]
    MILVUS_COLLECTION: str = os.environ["MILVUS_COLLECTION"]

    RAG_TOP_K_FREE: int = _env_int("RAG_TOP_K_FREE", DEFAULT_TOP_K_FREE, 1, 20)
    RAG_TOP_K_PAID: int = _env_int("RAG_TOP_K_PAID", DEFAULT_TOP_K_PAID, 1, 20)
    RAG_MIN_SIMILARITY: float = _env_float("RAG_MIN_SIMILARITY", DEFAULT_MIN_SIMILARITY, 0.0, 1.0)
    RAG_MIN_LEXICAL_COVERAGE: float = _env_float("RAG_MIN_LEXICAL_COVERAGE", DEFAULT_MIN_LEXICAL_COVERAGE, 0.0, 1.0)
    RAG_DENSE_CANDIDATES: int = _env_int("RAG_DENSE_CANDIDATES", DEFAULT_DENSE_CANDIDATES, 1, 1000)
    RAG_LEXICAL_CANDIDATES: int = _env_int("RAG_LEXICAL_CANDIDATES", DEFAULT_LEXICAL_CANDIDATES, 1, 1000)
    RAG_RRF_K: int = _env_int("RAG_RRF_K", DEFAULT_RRF_K, 1, 1000)
    RAG_DEFAULT_DOCUMENT_ID: str = os.getenv("RAG_DEFAULT_DOCUMENT_ID", DEFAULT_DOCUMENT_ID).strip()

    NEO4J_URI: str = os.environ["NEO4J_URI"]
    NEO4J_USER: str = os.environ["NEO4J_USER"]
    NEO4J_PASSWORD: str = os.environ["NEO4J_PASSWORD"]

    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.environ["CORS_ORIGINS"].split(",")
        if origin.strip()
    ]

    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "tunnel").strip().lower()

    LLM_MAX_TOKENS: int = int(os.getenv("LLM_MAX_TOKENS", "2048"))

    # Mô hình đang phục vụ trả phần suy luận ngay trong 'content' và chỉ đóng bằng </think>.
    # Với ngữ cảnh RAG đầy đủ, phần suy luận thường dài hơn LLM_MAX_TOKENS nên bị cắt trước khi
    # có </think>, và toàn bộ suy luận thô lọt ra thành câu trả lời. Vì vậy mặc định tắt chế độ
    # suy luận; chỉ bật lại khi máy chủ LLM tách được reasoning ra khỏi content.
    LLM_ENABLE_THINKING: bool = _env_bool("LLM_ENABLE_THINKING", "false")

    TUNNEL_API_URL: str = os.getenv("TUNNEL_API_URL", "").strip()
    TUNNEL_MODEL_NAME: str = os.getenv("TUNNEL_MODEL_NAME", "google/gemma-4-26B-A4B-it").strip()
    TUNNEL_TIMEOUT: int = int(os.getenv("TUNNEL_TIMEOUT", "120"))
    TUNNEL_API_KEY: str = os.getenv("TUNNEL_API_KEY", "").strip()
    TUNNEL_SEND_THINKING_FLAG: bool = _env_bool("TUNNEL_SEND_THINKING_FLAG", "true")

    LOCAL_MODEL_REPO: str = os.getenv("LOCAL_MODEL_REPO", "Qwen/Qwen3-4B-GGUF")
    LOCAL_MODEL_FILENAME: str = os.getenv("LOCAL_MODEL_FILENAME", "Qwen3-4B-Q4_K_M.gguf")
    LOCAL_MODEL_PATH: str = os.getenv("LOCAL_MODEL_PATH", "")
    LOCAL_MODEL_THREADS: int = int(os.getenv("LOCAL_MODEL_THREADS", "4"))
    LOCAL_MODEL_CTX_SIZE: int = int(os.getenv("LOCAL_MODEL_CTX_SIZE", "8192"))
    LOCAL_MODEL_GPU_LAYERS: int = int(os.getenv("LOCAL_MODEL_GPU_LAYERS", "0"))
    LOCAL_MODEL_NAME: str = os.getenv("LOCAL_MODEL_NAME", "Qwen/Qwen3.5-4B")

    @property
    def ACTIVE_MODEL_NAME(self) -> str:
        if self.LLM_PROVIDER == "tunnel":
            return self.TUNNEL_MODEL_NAME
        return self.LOCAL_MODEL_NAME

settings = Settings()

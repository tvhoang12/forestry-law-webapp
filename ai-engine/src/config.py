import os
from pathlib import Path
from dotenv import load_dotenv

# Try loading .env from multiple candidate paths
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


class Settings:
    PORT: int = int(os.getenv("PORT", "8000"))
    HOST: str = os.getenv("HOST", "0.0.0.0")

    # Embedding Model
    MODEL_NAME: str = os.environ["EMBEDDING_MODEL_NAME"]
    MODEL_CACHE_DIR: str = os.getenv("HF_HOME", "/root/.cache/huggingface")

    # Milvus Vector Database
    MILVUS_URI: str = os.environ["MILVUS_URL"]
    MILVUS_COLLECTION: str = os.environ["MILVUS_COLLECTION"]

    # Neo4j Graph Database
    NEO4J_URI: str = os.environ["NEO4J_URI"]
    NEO4J_USER: str = os.environ["NEO4J_USER"]
    NEO4J_PASSWORD: str = os.environ["NEO4J_PASSWORD"]

    # HTTP access control
    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.environ["CORS_ORIGINS"].split(",")
        if origin.strip()
    ]

    # LLM Provider: "tunnel" calls a remote OpenAI-compatible server (Qwen hosted on a GPU server),
    # "local" loads a GGUF model in-process. Exactly one provider is used; there is no fallback.
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "tunnel").strip().lower()

    # Upper bound on generated tokens for the answer synthesis step.
    LLM_MAX_TOKENS: int = int(os.getenv("LLM_MAX_TOKENS", "2048"))

    # Remote OpenAI-compatible LLM (vLLM / llama.cpp server / Ollama behind a tunnel or reverse proxy)
    TUNNEL_API_URL: str = os.getenv("TUNNEL_API_URL", "").strip()
    TUNNEL_MODEL_NAME: str = os.getenv("TUNNEL_MODEL_NAME", "Qwen/Qwen3.5-4B").strip()
    TUNNEL_TIMEOUT: int = int(os.getenv("TUNNEL_TIMEOUT", "120"))
    TUNNEL_API_KEY: str = os.getenv("TUNNEL_API_KEY", "").strip()
    # Sends chat_template_kwargs.enable_thinking so Qwen3 skips <think> reasoning on simple steps.
    # vLLM and llama.cpp server read it; set to false if your server rejects unknown fields.
    TUNNEL_SEND_THINKING_FLAG: bool = _env_bool("TUNNEL_SEND_THINKING_FLAG", "true")

    # Local Qwen LLM Configuration (In-Process CPU GGUF), used only when LLM_PROVIDER=local
    LOCAL_MODEL_REPO: str = os.getenv("LOCAL_MODEL_REPO", "Qwen/Qwen3-4B-GGUF")
    LOCAL_MODEL_FILENAME: str = os.getenv("LOCAL_MODEL_FILENAME", "Qwen3-4B-Q4_K_M.gguf")
    LOCAL_MODEL_PATH: str = os.getenv("LOCAL_MODEL_PATH", "")  # Đường dẫn file nếu đã mount sẵn vào /app/models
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

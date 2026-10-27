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

    # Local Qwen LLM Configuration (In-Process CPU GGUF)
    LOCAL_MODEL_REPO: str = os.getenv("LOCAL_MODEL_REPO", "Qwen/Qwen3-4B-GGUF")
    LOCAL_MODEL_FILENAME: str = os.getenv("LOCAL_MODEL_FILENAME", "qwen3-4b-instruct-q4_k_m.gguf")
    LOCAL_MODEL_PATH: str = os.getenv("LOCAL_MODEL_PATH", "")  # Đường dẫn file nếu đã mount sẵn vào /app/models
    LOCAL_MODEL_THREADS: int = int(os.getenv("LOCAL_MODEL_THREADS", "4"))
    LOCAL_MODEL_CTX_SIZE: int = int(os.getenv("LOCAL_MODEL_CTX_SIZE", "8192"))
    LOCAL_MODEL_NAME: str = os.getenv("LOCAL_MODEL_NAME", "Qwen/Qwen3-4B-Local")

    # Google Gemini LLM (BACKUP - COMMENTED OUT IN ACTIVE LOGIC)
    # GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    # GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

settings = Settings()

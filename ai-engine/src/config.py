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

    # Google Gemini LLM
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.environ["GEMINI_MODEL"]

settings = Settings()

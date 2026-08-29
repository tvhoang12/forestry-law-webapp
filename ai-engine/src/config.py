import os
import json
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
    MODEL_NAME: str = os.getenv(
        "EMBEDDING_MODEL_NAME",
        "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    )
    MODEL_CACHE_DIR: str = os.getenv("HF_HOME", "/root/.cache/huggingface")

    # Milvus Vector Database
    MILVUS_URI: str = os.getenv("MILVUS_URL", os.getenv("MILVUS_URI", "http://localhost:19530"))
    MILVUS_COLLECTION: str = os.getenv("MILVUS_COLLECTION", "luat_lam_nghiep_2026")

    # Neo4j Graph Database
    NEO4J_URI: str = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    NEO4J_USER: str = os.getenv("NEO4J_USER", "neo4j")
    NEO4J_PASSWORD: str = os.getenv("NEO4J_PASSWORD", "password123")

    # Google Gemini LLM
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    def __init__(self):
        # Fallback to credential.json if GEMINI_API_KEY not found
        if not self.GEMINI_API_KEY:
            for cred_path in [
                base_dir.parent / "backend" / "credential.json",
                base_dir / "credential.json",
                Path("/app/credential.json"),
            ]:
                if cred_path.exists():
                    try:
                        with open(cred_path, "r", encoding="utf-8") as f:
                            data = json.load(f)
                            self.GEMINI_API_KEY = data.get("apiKeys", {}).get("gemini", "")
                            if self.GEMINI_API_KEY:
                                break
                    except Exception:
                        pass

settings = Settings()

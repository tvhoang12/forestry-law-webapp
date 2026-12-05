import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from src.config import settings
from src.services.embedding_service import embedding_service
from src.services.llm_service import llm_service
from src.services.multi_agent_graph import multi_agent_service
from src.services.rag_service import rag_service
from src.routers.api_v1 import router as api_v1_router

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("ai_service.main")

# Filter out repetitive successful GET /health access logs from Docker healthcheck
class HealthCheckFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        # Suppress 200 OK access logs for /health, but let errors (4xx/5xx) through
        msg = record.getMessage()
        if "GET /health" in msg and "200 OK" in msg:
            return False
        return True

logging.getLogger("uvicorn.access").addFilter(HealthCheckFilter())

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application Lifespan Event: Preloads AI models asynchronously and initializes DB clients.
    """
    logger.info("==================================================")
    logger.info("STARTING FORESTRY LAW AI MICROSERVICE (FastAPI)")
    logger.info("==================================================")
    
    # 1. Load the embedding model before advertising the service as ready.
    try:
        embedding_service.initialize()
        if not embedding_service.is_ready:
            raise RuntimeError("Embedding model did not become ready within the startup timeout")
    except Exception as e:
        logger.error(f"Failed to load embedding model: {e}")
        raise

    # 2. Connect Milvus & Neo4j. Searches reconnect on demand, and fail while they are down.
    rag_service.initialize()

    # 3. Validate the LLM provider and build the agent graph. A wrong setup stops the service.
    llm_service.initialize()
    multi_agent_service.initialize()

    logger.info("AI Microservice is ready to accept requests on port %d!", settings.PORT)
    yield
    logger.info("Shutting down AI Microservice...")

# Initialize FastAPI App
app = FastAPI(
    title="Forestry Law AI Microservice",
    description="Dedicated AI Inference & Hybrid RAG Microservice for Forestry Law Web App",
    version="1.0.0",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Healthcheck Endpoint
@app.get("/health", tags=["Health"])
async def health_check():
    dependencies = {
        "embedding": embedding_service.is_ready,
        **rag_service.health,
        "llm": llm_service.health,
    }
    # Sẵn sàng khi có mô hình embedding, Milvus, collection rag_corpus_v2 và kho BM25 dựng từ collection.
    required_ready = bool(
        dependencies["embedding"]
        and dependencies["milvus"]
        and dependencies["milvus_collection_loaded"]
        and dependencies["corpus_index"]
    )
    health = {
        "status": "healthy" if required_ready else "starting",
        "service": "forestry-ai-service",
        "ready": required_ready,
        "dependencies": dependencies,
        "model_loaded": dependencies["embedding"],
        "model_loading": embedding_service.is_loading,
        "collection_loaded": dependencies.get("milvus_collection_loaded", False),
        "model_name": settings.MODEL_NAME,
        "llm_model": settings.ACTIVE_MODEL_NAME,
    }
    if not required_ready:
        return JSONResponse(status_code=503, content=health)
    return health

# Register Routers
app.include_router(api_v1_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.main:app", host=settings.HOST, port=settings.PORT, reload=False)

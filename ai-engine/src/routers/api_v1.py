from typing import List, Optional, Dict, Any, Literal
import json
import logging
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, model_validator
from starlette.concurrency import run_in_threadpool
from src.config import settings
from src.services.embedding_service import embedding_service
from src.services.llm_service import LLMServiceError
from src.services.multi_agent_graph import multi_agent_service
from src.services.rag_service import RetrievalUnavailableError, rag_service

router = APIRouter(prefix="/api/v1", tags=["AI Engine"])
logger = logging.getLogger("ai_service.api")


def _to_http_error(e: Exception) -> HTTPException:
    """502 when the LLM server fails, 503 when Milvus/Neo4j cannot be queried, 500 otherwise."""
    if isinstance(e, LLMServiceError):
        return HTTPException(status_code=502, detail=f"LLM error: {e}")
    if isinstance(e, RetrievalUnavailableError):
        return HTTPException(status_code=503, detail=f"Retrieval error: {e}")
    return HTTPException(status_code=500, detail=f"AI engine error: {e}")


class EmbeddingRequest(BaseModel):
    text: Optional[str] = Field(None, min_length=1, description="Single text string to encode")
    texts: Optional[List[str]] = Field(None, min_length=1, max_length=64, description="List of text strings to encode in batch")

    @model_validator(mode="after")
    def validate_input(self) -> "EmbeddingRequest":
        if (self.text is None) == (self.texts is None):
            raise ValueError("Provide exactly one of 'text' or 'texts'.")
        if self.text is not None and not self.text.strip():
            raise ValueError("'text' must not be blank.")
        if self.texts is not None and any(not text.strip() for text in self.texts):
            raise ValueError("'texts' must not contain blank values.")
        return self

class EmbeddingResponse(BaseModel):
    success: bool = True
    embedding: Optional[List[float]] = None
    embeddings: Optional[List[List[float]]] = None
    dimension: int = 384

class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000, description="Legal question or search query")
    top_k: int = Field(4, ge=1, le=20, description="Number of results to retrieve")

class SearchResponse(BaseModel):
    success: bool = True
    context: str
    references: List[str]
    matches: List[Dict[str, Any]]

class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000, description="User legal query")
    top_k: int = Field(4, ge=1, le=20, description="Top context documents to retrieve")

class AskResponse(BaseModel):
    success: bool = True
    answer: str
    context: str
    references: List[str]
    model: str
    usage: Dict[str, int] = Field(default_factory=dict)

class ChatMessageItem(BaseModel):
    role: Literal["user", "assistant", "system"] = Field("user", description="Message role")
    content: str = Field(..., min_length=1, max_length=10000, description="Message text content")

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000, description="User legal question or chat turn")
    session_id: Optional[str] = Field("default_session", min_length=1, max_length=128, description="Conversation Session / Thread ID")
    user_tier: Literal["free", "paid"] = Field("free", description="User subscription tier")
    history: Optional[List[ChatMessageItem]] = Field(default_factory=list, max_length=12, description="Recent conversation history")

class ChatResponse(BaseModel):
    success: bool = True
    answer: str
    session_id: str
    user_tier: str
    context: str
    references: List[str]
    rewritten_query: Optional[str] = None
    model: str
    agent_orchestrator: str
    usage: Dict[str, int] = Field(default_factory=dict)


@router.post("/embeddings", response_model=EmbeddingResponse)
async def generate_embeddings(payload: EmbeddingRequest):
    """Generates normalized dense vector embeddings using paraphrase-multilingual-MiniLM-L12-v2."""
    if not payload.text and not payload.texts:
        raise HTTPException(status_code=400, detail="Either 'text' or 'texts' must be provided.")

    try:
        if payload.text is not None:
            vec = await run_in_threadpool(embedding_service.encode, payload.text)
            return EmbeddingResponse(embedding=vec, dimension=len(vec))
        elif payload.texts is not None:
            vecs = await run_in_threadpool(embedding_service.encode_batch, payload.texts)
            dim = len(vecs[0]) if len(vecs) > 0 else 384
            return EmbeddingResponse(embeddings=vecs, dimension=dim)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Embedding error: {str(e)}")

@router.post("/rag/search", response_model=SearchResponse)
async def search_legal_context(payload: SearchRequest):
    """Hybrid Search combining Milvus Vector Search and Neo4j Knowledge Graph Traversal."""
    try:
        res = await run_in_threadpool(rag_service.search_hybrid, payload.query, payload.top_k)
        return SearchResponse(
            context=res.get("context", ""),
            references=res.get("references", []),
            matches=res.get("matches", [])
        )
    except Exception as e:
        raise _to_http_error(e)

@router.post("/rag/ask", response_model=AskResponse)
async def ask_legal_question(payload: AskRequest):
    """End-to-End RAG: Vector Search + Graph Traversal + one grounded LLM generation (Single Query)."""
    try:
        res = await run_in_threadpool(rag_service.ask, payload.question, payload.top_k)
        return AskResponse(
            answer=res.get("answer", ""),
            context=res.get("context", ""),
            references=res.get("references", []),
            model=res.get("model", ""),
            usage=res.get("usage", {}),
        )
    except Exception as e:
        raise _to_http_error(e)

@router.post("/rag/chat", response_model=ChatResponse)
async def chat_multi_agent_session(payload: ChatRequest):
    """Conversational Context-Aware Multi-Agent RAG with LangGraph: - Supervisor / Intent Router Agent - Contextual Query Rewriter Agent (resolves pronouns & context) - Hybrid Knowledge Graph & Vector Search Agent - Legal Reasoning & Synthesis Agent - Compliance & Citation Auditor (Critic Agent) Errors are returned as HTTP errors; there is no fallback answer path."""
    try:
        raw_history = [{"role": h.role, "content": h.content} for h in (payload.history or [])]
        res = await multi_agent_service.chat(
            question=payload.message,
            session_id=payload.session_id or "default_session",
            user_tier=payload.user_tier or "free",
            history=raw_history,
        )
        return ChatResponse(
            answer=res.get("answer", ""),
            session_id=res.get("session_id", payload.session_id or "default_session"),
            user_tier=res.get("user_tier", payload.user_tier or "free"),
            context=res.get("context", ""),
            references=res.get("references", []),
            rewritten_query=res.get("rewritten_query", payload.message),
            model=res.get("model", settings.ACTIVE_MODEL_NAME),
            agent_orchestrator=res.get("agent_orchestrator", "LANGGRAPH_MULTI_AGENT"),
            usage=res.get("usage", {}),
        )
    except Exception as e:
        raise _to_http_error(e)


def _sse(event: str, data: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/rag/chat/stream")
async def chat_multi_agent_stream(payload: ChatRequest):
    """Như /rag/chat nhưng trả text/event-stream: status, token, replace, done hoặc error."""
    raw_history = [{"role": h.role, "content": h.content} for h in (payload.history or [])]

    async def events():
        try:
            async for event, data in multi_agent_service.chat_stream(
                question=payload.message,
                session_id=payload.session_id or "default_session",
                user_tier=payload.user_tier or "free",
                history=raw_history,
            ):
                if event == "done":
                    data = {"success": True, **data}
                yield _sse(event, data)
        except Exception as e:
            logger.exception("Streaming chat failed")
            err = _to_http_error(e)
            yield _sse("error", {"status": err.status_code, "detail": err.detail})

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )

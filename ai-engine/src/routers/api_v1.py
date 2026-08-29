from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from src.services.embedding_service import embedding_service
from src.services.rag_service import rag_service

router = APIRouter(prefix="/api/v1", tags=["AI Engine"])

# ============================================================
# Request / Response Schemas
# ============================================================

class EmbeddingRequest(BaseModel):
    text: Optional[str] = Field(None, description="Single text string to encode")
    texts: Optional[List[str]] = Field(None, description="List of text strings to encode in batch")

class EmbeddingResponse(BaseModel):
    success: bool = True
    embedding: Optional[List[float]] = None
    embeddings: Optional[List[List[float]]] = None
    dimension: int = 384

class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, description="Legal question or search query")
    top_k: int = Field(4, ge=1, le=20, description="Number of results to retrieve")

class SearchResponse(BaseModel):
    success: bool = True
    context: str
    references: List[str]
    matches: List[Dict[str, Any]]

class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, description="User legal query")
    top_k: int = Field(4, ge=1, le=20, description="Top context documents to retrieve")

class AskResponse(BaseModel):
    success: bool = True
    answer: str
    context: str
    references: List[str]
    model: str

# ============================================================
# API Endpoints
# ============================================================

@router.post("/embeddings", response_model=EmbeddingResponse)
async def generate_embeddings(payload: EmbeddingRequest):
    """
    Generates normalized dense vector embeddings using paraphrase-multilingual-MiniLM-L12-v2.
    """
    if not payload.text and not payload.texts:
        raise HTTPException(status_code=400, detail="Either 'text' or 'texts' must be provided.")

    try:
        if payload.text is not None:
            vec = embedding_service.encode(payload.text)
            return EmbeddingResponse(embedding=vec, dimension=len(vec))
        elif payload.texts is not None:
            vecs = embedding_service.encode_batch(payload.texts)
            dim = len(vecs[0]) if len(vecs) > 0 else 384
            return EmbeddingResponse(embeddings=vecs, dimension=dim)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Embedding error: {str(e)}")

@router.post("/rag/search", response_model=SearchResponse)
async def search_legal_context(payload: SearchRequest):
    """
    Hybrid Search combining Milvus Vector Search and Neo4j Knowledge Graph Traversal.
    """
    try:
        res = rag_service.search_hybrid(payload.query, top_k=payload.top_k)
        return SearchResponse(
            context=res.get("context", ""),
            references=res.get("references", []),
            matches=res.get("matches", [])
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hybrid search error: {str(e)}")

@router.post("/rag/ask", response_model=AskResponse)
async def ask_legal_question(payload: AskRequest):
    """
    End-to-End RAG: Vector Search + Graph Traversal + Gemini LLM Answer Generation.
    """
    try:
        res = rag_service.ask(payload.question, top_k=payload.top_k)
        return AskResponse(
            answer=res.get("answer", ""),
            context=res.get("context", ""),
            references=res.get("references", []),
            model=res.get("model", "")
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"RAG processing error: {str(e)}")

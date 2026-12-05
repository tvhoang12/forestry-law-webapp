# syntax=docker/dockerfile:1.7
# ============================================================
# Dockerfile — Forestry Law AI Microservice (Python FastAPI)
# ============================================================

FROM python:3.11-slim

# Prevent Python from writing .pyc files and enable unbuffered logging
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/root/.cache/huggingface

WORKDIR /app

# Install curl for container healthcheck
# [Host Model]: Tạm thời comment out build-essential & cmake (chỉ cần khi compile llama-cpp-python CPU AVX2 để host model cục bộ)
# build-essential \
# cmake \
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies first for efficient layer caching
# Use the CPU wheel so pip does not pull the CUDA dependency tree.
RUN --mount=type=cache,target=/root/.cache/pip \
        pip install --index-url https://download.pytorch.org/whl/cpu \
            'torch==2.6.0+cpu' && \
        true

COPY requirements.txt .

RUN --mount=type=cache,target=/root/.cache/pip \
        pip install --cache-dir /root/.cache/pip \
            --extra-index-url https://download.pytorch.org/whl/cpu \
            --prefer-binary \
            -r requirements.txt

# Copy source code and data files
COPY src/ ./src/
COPY scripts/ ./scripts/
# Kho RAG một file (rag_corpus_v3) đi kèm image: dịch vụ rag-ingest chỉ nạp file này vào Milvus và Neo4j
# (scripts/rag_pipeline.py ingest), không cần dữ liệu nguồn trên máy chủ.
COPY corpus/rag_corpus.json ./corpus/rag_corpus.json

# Expose FastAPI port
EXPOSE 8001

# Health check
HEALTHCHECK --interval=20s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://localhost:8001/health || exit 1

# Start Uvicorn ASGI server
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8001", "--workers", "1"]

#!/usr/bin/env python3
"""
Chu trình dữ liệu RAG từ đầu đến cuối (B12).

Các bước (mỗi bước lỗi thì dừng và thoát mã khác 0, không bỏ qua bước nào):
  extract   giải nén data_RAG_new.zip vào ai-engine/data (processed/, raw_crawled/)
  build     dựng kho data/processed/rag_corpus_v2.json và báo cáo từ thư mục đã giải nén
  validate  kiểm tra lại kho trên đĩa (lược đồ, chunk_id trùng, trường rỗng, giới hạn Milvus, sha256)
  milvus    nhúng theo cửa sổ token và nạp vào collection MILVUS_COLLECTION
  neo4j     nạp đồ thị văn bản, Điều, Khoản, quan hệ sửa đổi
  all       chạy lần lượt cả năm bước trên

Ví dụ trên máy chủ (dịch vụ rag-ingest trong docker-compose.yml, profile "ingest"):
  docker compose --profile ingest run --rm rag-ingest all
  docker compose --profile ingest run --rm rag-ingest all --recreate     # nạp lại collection/đồ thị đã có
Chạy trực tiếp:  python -X utf8 scripts/rag_pipeline.py build
"""

import argparse
import json
import shutil
import sys
import zipfile
from pathlib import Path, PurePosixPath
from typing import Callable, Dict, List, Optional

SCRIPTS_DIR = Path(__file__).resolve().parent
BASE_DIR = SCRIPTS_DIR.parent
for _path in (str(BASE_DIR), str(SCRIPTS_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

import build_rag_corpus  # noqa: E402

DEFAULT_ZIP = BASE_DIR / "data_RAG_new.zip"
DEFAULT_DATA_DIR = BASE_DIR / "data"
STAGES = ("extract", "build", "validate", "milvus", "neo4j")


class PipelineError(RuntimeError):
    pass


def stage_extract(args: argparse.Namespace) -> None:
    zip_path: Path = args.zip
    data_dir: Path = args.data_dir
    if not zip_path.is_file():
        raise PipelineError(f"Không tìm thấy {zip_path}.")
    root = data_dir.resolve()
    written = 0
    with zipfile.ZipFile(zip_path) as archive:
        for info in archive.infolist():
            name = PurePosixPath(info.filename)
            if not name.parts or name.parts[0] != "data" or info.is_dir():
                continue
            if name.is_absolute() or ".." in name.parts:
                raise PipelineError(f"Đường dẫn không an toàn trong zip: {info.filename}")
            target = (root / Path(*name.parts[1:])).resolve()
            if root not in target.parents:
                raise PipelineError(f"Đường dẫn ra ngoài thư mục dữ liệu: {info.filename}")
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(info) as src, target.open("wb") as dst:
                shutil.copyfileobj(src, dst)
            written += 1
    if not (root / build_rag_corpus.MAIN_FILE).is_file():
        raise PipelineError(f"Sau khi giải nén không thấy {root / build_rag_corpus.MAIN_FILE}.")
    print(f"✅ extract: {written} file từ {zip_path} vào {root}")


def stage_build(args: argparse.Namespace) -> None:
    argv = ["--input-dir", str(args.data_dir), "--output", str(args.corpus), "--report", str(args.report)]
    if args.include_raw_full:
        argv += ["--include-raw-full", *args.include_raw_full]
    if build_rag_corpus.main(argv) != 0:
        raise PipelineError("Bước build thất bại (xem lỗi ở trên và báo cáo).")


def stage_validate(args: argparse.Namespace) -> None:
    path: Path = args.corpus
    if not path.is_file():
        raise PipelineError(f"Không tìm thấy kho {path}.")
    with path.open(encoding="utf-8") as stream:
        corpus = json.load(stream)
    errors = build_rag_corpus.validate_corpus(corpus)
    if corpus.get("chunks") and corpus.get("corpus_sha256") != build_rag_corpus.corpus_sha256(corpus["chunks"]):
        errors.append("corpus_sha256 không khớp nội dung chunks (file đã bị sửa sau khi dựng).")
    if errors:
        for error in errors:
            print(f"LỖI: {error}", file=sys.stderr)
        raise PipelineError(f"Kho {path} có {len(errors)} lỗi.")
    print(f"✅ validate: {len(corpus['chunks'])} đoạn, {len(corpus['documents'])} văn bản, sha256 {corpus['corpus_sha256'][:12]}…")


def stage_milvus(args: argparse.Namespace) -> None:
    import json_to_milvus

    argv = ["--corpus", str(args.corpus), "--overlap", str(args.overlap)]
    if args.recreate:
        argv.append("--recreate")
    if json_to_milvus.main(argv) != 0:
        raise PipelineError("Bước milvus thất bại.")


def stage_neo4j(args: argparse.Namespace) -> None:
    import corpus_to_neo4j

    argv = ["--corpus", str(args.corpus)]
    if args.recreate:
        argv.append("--recreate")
    if corpus_to_neo4j.main(argv) != 0:
        raise PipelineError("Bước neo4j thất bại.")


HANDLERS: Dict[str, Callable[[argparse.Namespace], None]] = {
    "extract": stage_extract,
    "build": stage_build,
    "validate": stage_validate,
    "milvus": stage_milvus,
    "neo4j": stage_neo4j,
}


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Chu trình dữ liệu RAG: extract, build, validate, milvus, neo4j, all.")
    parser.add_argument("stage", choices=STAGES + ("all",))
    parser.add_argument("--zip", type=Path, default=DEFAULT_ZIP)
    parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    parser.add_argument("--corpus", type=Path, default=build_rag_corpus.DEFAULT_OUTPUT)
    parser.add_argument("--report", type=Path, default=build_rag_corpus.DEFAULT_REPORT)
    parser.add_argument("--recreate", action="store_true", help="Cho phép xóa collection Milvus / nút Neo4j đã có để nạp lại.")
    parser.add_argument("--overlap", type=int, default=32, help="Số token gối giữa hai cửa sổ embedding.")
    parser.add_argument("--include-raw-full", nargs="+", metavar="DOCUMENT_ID", help="Chuyển cho bước build (tùy chọn).")
    args = parser.parse_args(argv)

    stages = STAGES if args.stage == "all" else (args.stage,)
    for stage in stages:
        print(f"===== {stage} =====")
        try:
            HANDLERS[stage](args)
        except PipelineError as exc:
            print(f"LỖI ở bước {stage}: {exc}", file=sys.stderr)
            return 1
    print("✅ Hoàn tất: " + ", ".join(stages))
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Chu trình dữ liệu RAG (B12)."""

import argparse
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

from src.services import corpus_store  # noqa: E402

DEFAULT_ZIP = BASE_DIR / "data_RAG_new.zip"
DEFAULT_DATA_DIR = BASE_DIR / "data"
MAIN_FILE = "processed/all_documents_5w1h.json"
STAGES = ("extract", "build", "validate", "milvus", "neo4j")
GROUPS = {
    "ingest": ("validate", "milvus", "neo4j"),
    "all": ("build", "validate", "milvus", "neo4j"),
}


class PipelineError(RuntimeError):
    pass


def stage_extract(args: argparse.Namespace) -> None:
    zip_path: Path = args.zip
    data_dir: Path = args.data_dir or DEFAULT_DATA_DIR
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
    if not (root / MAIN_FILE).is_file():
        raise PipelineError(f"Sau khi giải nén không thấy {root / MAIN_FILE}.")
    print(f"✅ extract: {written} file từ {zip_path} vào {root}")


def stage_build(args: argparse.Namespace) -> None:
    import build_rag_corpus

    source = ["--input-dir", str(args.data_dir)] if args.data_dir else ["--input-zip", str(args.zip)]
    argv = [*source, "--output", str(args.corpus)]
    if args.report:
        argv += ["--report", str(args.report)]
    if args.include_draft_examples:
        argv.append("--include-draft-examples")
    if build_rag_corpus.main(argv) != 0:
        raise PipelineError("Bước build thất bại (xem lỗi ở trên).")


def stage_validate(args: argparse.Namespace) -> None:
    path: Path = args.corpus
    try:
        corpus = corpus_store.load_corpus(path)
    except corpus_store.CorpusFileError as exc:
        raise PipelineError(str(exc)) from exc
    errors = corpus_store.validate_corpus(corpus)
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
    parser = argparse.ArgumentParser(
        description="Chu trình dữ liệu RAG: extract, build, validate, milvus, neo4j; nhóm ingest, all."
    )
    parser.add_argument("stage", choices=STAGES + tuple(GROUPS))
    parser.add_argument("--zip", type=Path, default=DEFAULT_ZIP, help="Nguồn của extract, và của build khi không có --data-dir.")
    parser.add_argument("--data-dir", type=Path, help=f"Thư mục dữ liệu nguồn cho build (đích của extract, mặc định {DEFAULT_DATA_DIR}).")
    parser.add_argument("--corpus", type=Path, default=corpus_store.DEFAULT_CORPUS_PATH)
    parser.add_argument("--report", type=Path, help="Tùy chọn: build ghi riêng báo cáo ra file này (báo cáo đã nằm trong kho).")
    parser.add_argument("--include-draft-examples", action="store_true", help="build: đưa cả ví dụ minh hoạ chưa duyệt vào kho.")
    parser.add_argument("--recreate", action="store_true", help="Cho phép xóa collection Milvus / nút Neo4j đã có để nạp lại.")
    parser.add_argument("--overlap", type=int, default=32, help="Số token gối giữa hai cửa sổ embedding.")
    args = parser.parse_args(argv)

    stages = GROUPS.get(args.stage, (args.stage,))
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

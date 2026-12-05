#!/usr/bin/env python3
"""Normalize the consolidated 5W1H dataset used by the RAG pipeline."""

import json
import shutil
import sys
from pathlib import Path
from typing import Any


BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_INPUT = BASE_DIR / "data" / "processed" / "all_documents_5w1h.json"


def normalize_value(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: normalize_value(item) for key, item in value.items()}
    if isinstance(value, list):
        return [normalize_value(item) for item in value]
    if not isinstance(value, str):
        return value

    replacements = {
        "diện tích liền vùng từ 0, ha trở lên; độ tàn che từ 0, trở lên.":
            "diện tích liền vùng từ 0,3 ha trở lên; độ tàn che từ 0,1 trở lên.",
        "diện tích liên vùng từ 0, ha trở lên; độ tàn che từ 0, trở lên.":
            "diện tích liên vùng từ 0,3 ha trở lên; độ tàn che từ 0,1 trở lên.",
        # Lỗi gõ trong bản thô Nghị định 156/2018/NĐ-CP (khoản 1 Điều 3).
        "Phát triển rùng là hoạt động": "Phát triển rừng là hoạt động",
    }
    for source, target in replacements.items():
        value = value.replace(source, target)
    return value


def normalize_file(input_path: Path, output_path: Path) -> int:
    with input_path.open(encoding="utf-8") as stream:
        data = json.load(stream)

    if not isinstance(data, list):
        raise ValueError("RAG dataset must be a JSON array of chunks")

    normalized = normalize_value(data)
    if output_path == input_path:
        backup_path = input_path.with_suffix(input_path.suffix + ".bak")
        shutil.copy2(input_path, backup_path)

    with output_path.open("w", encoding="utf-8") as stream:
        json.dump(normalized, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
    return len(normalized)


if __name__ == "__main__":
    source = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_INPUT
    count = normalize_file(source, source)
    print(f"Normalized {count} RAG chunks: {source}")
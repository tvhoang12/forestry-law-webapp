#!/usr/bin/env python3
"""
Script tổng hợp toàn bộ các tệp dữ liệu đã xử lý 5W1H thành một tệp duy nhất:
1. Quét toàn bộ 28 tệp JSON trong: ai-engine/data/processed/*.json
2. Đọc tệp Luật Lâm nghiệp hợp nhất 2026: ai-engine/scripts/luatlamnghiep_2026.json
3. Chuẩn hóa dữ liệu: xử lý null, đồng bộ schema, đảm bảo trường embedding_text
4. Xuất tệp tổng hợp: ai-engine/data/processed/all_documents_5w1h.json
"""

import os
import sys
import json
import glob
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = BASE_DIR / "data" / "processed"
CORE_LAW_PATH = BASE_DIR / "scripts" / "luatlamnghiep_2026.json"
OUTPUT_FILE = PROCESSED_DIR / "all_documents_5w1h.json"

def clean_value(val: any, default: str = "") -> str:
    if val is None:
        return default
    return str(val).strip()

def normalize_chunk(chunk: dict, fallback_doc_id: str = "unknown") -> dict:
    meta = chunk.get("document_metadata") or {}
    doc_id = clean_value(meta.get("document_id"), fallback_doc_id)
    doc_title = clean_value(meta.get("document_title"), "Văn bản pháp luật lâm nghiệp")
    doc_number = clean_value(meta.get("document_number"), "")

    chapter = clean_value(chunk.get("chapter"), "")
    article = clean_value(chunk.get("article"), "")
    clause_id = clean_value(chunk.get("clause_id"), "")
    original_text = clean_value(chunk.get("original_text"), "")
    search_text = clean_value(chunk.get("search_text"), "")
    parent_context = clean_value(chunk.get("parent_context"), "")
    embedding_text = clean_value(chunk.get("embedding_text"), "")
    hist_amend = chunk.get("historical_amendment")

    if not parent_context:
        parent_context = original_text or search_text

    # Đảm bảo nếu có ghi chú lịch sử sửa đổi thì đưa vào parent_context để RAG có đầy đủ dữ liệu
    if hist_amend and isinstance(hist_amend, dict) and hist_amend.get("historical_note"):
        hist_note = hist_amend["historical_note"]
        if "【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】" not in parent_context:
            parent_context = f"{parent_context}\n\n{hist_note}"

    if not search_text:
        header = f"[{doc_number} {article} {clause_id}]".strip()
        search_text = f"{header} {original_text[:300]}".strip()

    if not embedding_text:
        embedding_text = search_text or original_text

    # Giữ nguyên cấu trúc đầy đủ chuẩn 5W1H và dữ liệu đa thời kỳ
    norm_doc = {
        "document_metadata": {
            "document_id": doc_id,
            "document_type": clean_value(meta.get("document_type"), ""),
            "document_number": doc_number,
            "document_title": doc_title,
            "issuing_authority": clean_value(meta.get("issuing_authority"), ""),
            "issued_date": clean_value(meta.get("issued_date"), ""),
            "effective_date": clean_value(meta.get("effective_date"), ""),
            "legal_status": clean_value(meta.get("legal_status"), "in_force"),
            "source_file": clean_value(meta.get("source_file"), ""),
            "target_amended_doc": clean_value(meta.get("target_amended_doc"), "") or None
        },
        "chapter": chapter if chapter else None,
        "article": article,
        "clause_id": clause_id if clause_id else None,
        "original_text": original_text,
        "search_text": search_text,
        "parent_context": parent_context,
        "explanation_5w1h": chunk.get("explanation_5w1h") or {},
        "explanation_metadata": chunk.get("explanation_metadata") or {
            "explanation_source": "generated",
            "explanation_status": "draft",
            "explanation_version": "1.0"
        },
        "embedding_text": embedding_text
    }
    if hist_amend:
        norm_doc["historical_amendment"] = hist_amend
    return norm_doc

def main():
    print("=" * 60)
    print("🚀 BẮT ĐẦU TỔNG HỢP DỮ LIỆU PHÁP LUẬT LÂM NGHIỆP 5W1H")
    print("=" * 60)

    all_chunks = []
    doc_stats = {}

    # 1. Đọc tệp Luật Lâm nghiệp hợp nhất chính (luatlamnghiep_2026.json)
    if CORE_LAW_PATH.exists():
        print(f"📂 Đang nạp tệp Luật Lâm nghiệp hợp nhất: {CORE_LAW_PATH.name}...")
        try:
            with open(CORE_LAW_PATH, "r", encoding="utf-8") as f:
                core_data = json.load(f)
            if isinstance(core_data, list):
                for item in core_data:
                    norm = normalize_chunk(item, fallback_doc_id="luat_16_2017_qh14")
                    all_chunks.append(norm)
                doc_stats["Luật Lâm nghiệp VBHN 2026"] = len(core_data)
                print(f"   => Đã nạp {len(core_data)} chunks từ Luật Lâm nghiệp.")
            else:
                print(f"⚠️ Cảnh báo: Tệp {CORE_LAW_PATH.name} không phải danh sách JSON.")
        except Exception as e:
            print(f"❌ Lỗi đọc {CORE_LAW_PATH}: {e}")
    else:
        print(f"⚠️ Không tìm thấy tệp {CORE_LAW_PATH}")

    # 2. Quét toàn bộ tệp trong ai-engine/data/processed/*.json (ngoại trừ OUTPUT_FILE nếu đã có)
    processed_files = sorted(glob.glob(str(PROCESSED_DIR / "*.json")))
    print(f"\n📂 Tìm thấy {len(processed_files)} tệp trong {PROCESSED_DIR}...")

    sub_doc_count = 0
    for file_path in processed_files:
        p = Path(file_path)
        if p.name == OUTPUT_FILE.name:
            continue

        try:
            with open(p, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                fallback_id = p.stem.replace("_sample_5w1h", "")
                for item in data:
                    norm = normalize_chunk(item, fallback_doc_id=fallback_id)
                    all_chunks.append(norm)
                sub_doc_count += 1
                doc_name = norm["document_metadata"]["document_title"] or p.name
                doc_stats[p.name] = len(data)
                print(f"   [+] {p.name}: {len(data)} chunks ({doc_name[:50]}...)")
            else:
                print(f"   [-] Bỏ qua {p.name} (không phải mảng JSON)")
        except Exception as e:
            print(f"❌ Lỗi đọc {p.name}: {e}")

    # 3. Xuất file tổng hợp
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    print(f"\n💾 Đang ghi tổng hợp {len(all_chunks)} chunks vào {OUTPUT_FILE}...")
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(all_chunks, f, ensure_ascii=False, indent=2)

    file_size_mb = OUTPUT_FILE.stat().st_size / (1024 * 1024)
    print("=" * 60)
    print(f"✅ HOÀN TẤT TỔNG HỢP DỮ LIỆU!")
    print(f"- Tổng số văn bản đã xử lý: {len(doc_stats)}")
    print(f"- Tổng số chunks: {len(all_chunks)}")
    print(f"- Tệp kết quả: {OUTPUT_FILE}")
    print(f"- Kích thước tệp: {file_size_mb:.2f} MB")
    print("=" * 60)

if __name__ == "__main__":
    main()

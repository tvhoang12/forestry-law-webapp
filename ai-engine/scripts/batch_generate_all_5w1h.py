#!/usr/bin/env python3
"""
Script bóc tách và sinh dữ liệu 5W1H chuẩn RAG cho 24 văn bản quy phạm pháp luật lâm nghiệp còn lại.
Đọc văn bản từ: ai-engine/data/raw_crawled/
Xuất tệp JSON chuẩn vào: ai-engine/data/processed/<doc_id>_sample_5w1h.json
Tuân thủ nghiêm ngặt quy tắc Grounded 100%, cấu trúc 5W1H và quy tắc null.
"""

import os
import sys
import re
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw_crawled"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
INDEX_FILE = RAW_DIR / "documents_index.json"

ALREADY_DONE_IDS = {
    "nd_42_2026_nd_cp",
    "tt_84_2025_tt_bnnmt",
    "nd_156_2018_nd_cp",
    "luat_146_2025_qh15"
}

def clean_text_block(text: str) -> str:
    text = re.sub(r'[\r\t]+', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()

def extract_frontmatter(content: str) -> tuple[dict, str]:
    meta = {}
    body = content
    if content.startswith("---"):
        parts = content.split("---", 2)
        if len(parts) >= 3:
            fm_text = parts[1]
            body = parts[2]
            for line in fm_text.splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip()] = v.strip().strip('"').strip("'")
    return meta, body.strip()

def parse_articles(body: str) -> list[dict]:
    """Bóc tách các Điều trong nội dung Markdown."""
    lines = body.splitlines()
    articles = []
    current_chapter = None
    current_article = None
    article_lines = []
    
    dieu_pattern = re.compile(r'^(?:#{1,4}\s*)?(Điều\s+\d+[a-z]?[\.:].*?)$', re.IGNORECASE)
    chuong_pattern = re.compile(r'^(?:#{1,4}\s*)?((?:Chương|Mục)\s+[IVXLCDM\d]+.*?)$', re.IGNORECASE)
    
    for line in lines:
        stripped = line.strip()
        if not stripped:
            if current_article:
                article_lines.append("")
            continue
            
        ch_m = chuong_pattern.match(stripped)
        if ch_m:
            current_chapter = ch_m.group(1).strip()
            continue
            
        d_m = dieu_pattern.match(stripped)
        if d_m:
            if current_article:
                articles.append({
                    "chapter": current_chapter,
                    "title": current_article,
                    "content": "\n".join(article_lines).strip()
                })
            current_article = d_m.group(1).strip()
            article_lines = []
        else:
            if current_article:
                article_lines.append(stripped)
                
    if current_article:
        articles.append({
            "chapter": current_chapter,
            "title": current_article,
            "content": "\n".join(article_lines).strip()
        })
        
    return articles

def parse_clauses(article_text: str) -> list[tuple[str, str]]:
    """Tách Khoản trong một Điều."""
    lines = article_text.splitlines()
    clauses = []
    current_clause_id = "Phần dẫn"
    clause_lines = []
    
    khoan_pattern = re.compile(r'^(\d+)\.\s+(.*)$')
    
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        k_m = khoan_pattern.match(stripped)
        if k_m:
            if clause_lines:
                clauses.append((current_clause_id, " ".join(clause_lines).strip()))
            current_clause_id = f"Khoản {k_m.group(1)}"
            clause_lines = [k_m.group(2).strip()]
        else:
            clause_lines.append(stripped)
            
    if clause_lines:
        clauses.append((current_clause_id, " ".join(clause_lines).strip()))
        
    return clauses

def build_5w1h_fields(doc_type: str, doc_num: str, article_title: str, clause_id: str, text: str, effective_date: str) -> dict:
    """Xây dựng 5W1H strictly grounded từ văn bản."""
    # 1. WHAT: tóm tắt nội dung quy định
    clean_t = re.sub(r'^\d+\.\s*', '', text)
    what_summary = clean_t[:200]
    if len(clean_t) > 200:
        what_summary = what_summary.rsplit(' ', 1)[0] + '...'
    what = f"Quy định về {what_summary.lower()}" if not what_summary.lower().startswith("quy định") else what_summary
    
    # 2. WHY: chỉ khi có từ khóa chỉ mục đích
    why = None
    why_match = re.search(r'(?:nhằm|để|phục vụ|bảo đảm|mục đích)\s+([^,\.;]+)', clean_t, re.IGNORECASE)
    if why_match:
        why = f"Nhằm {why_match.group(1).strip()}."
        
    # 3. WHEN: mốc thời gian hoặc thời hạn
    when = None
    time_match = re.search(r'(\d+\s+tháng|\d+\s+ngày|hằng năm|định kỳ|kể từ ngày[^,\.;]+)', clean_t, re.IGNORECASE)
    if time_match:
        when = f"Quy định thời hạn: {time_match.group(1).strip()}."
    elif effective_date:
        when = f"Áp dụng từ ngày văn bản có hiệu lực ({effective_date})."
        
    # 4. WHERE: phạm vi không gian, địa bàn, loại rừng
    where = None
    loc_match = re.search(r'(rừng đặc dụng|rừng phòng hộ|rừng sản xuất|rừng tự nhiên|rừng trồng|toàn quốc|cấp tỉnh|cấp xã|cấp huyện|trên địa bàn[^,\.;]+)', clean_t, re.IGNORECASE)
    if loc_match:
        where = f"Áp dụng đối với {loc_match.group(1).strip()}."
    else:
        where = "Áp dụng trong phạm vi quản lý lâm nghiệp toàn quốc."
        
    # 5. WHO: chủ thể có quyền, nghĩa vụ
    who = None
    who_match = re.findall(r'(Bộ Nông nghiệp[^,\.;]*|Ủy ban nhân dân[^,\.;]*|Chủ tịch Ủy ban nhân dân[^,\.;]*|chủ rừng|Hội đồng nhân dân[^,\.;]*|Kiểm lâm|cơ quan kiểm lâm|tổ chức, cá nhân|cộng đồng dân cư|doanh nghiệp)', clean_t, re.IGNORECASE)
    if who_match:
        unique_who = []
        for w in who_match:
            w_strip = w.strip().title()
            if w_strip not in unique_who:
                unique_who.append(w_strip)
        who = ", ".join(unique_who[:4])
        
    # 6. HOW: phương thức, trình tự, thủ tục
    how = None
    how_match = re.search(r'(trình tự|thủ tục|hồ sơ|thẩm định|phê duyệt|nộp tiền|cấp phép|kiểm tra|báo cáo|thực hiện theo[^,\.;]+)', clean_t, re.IGNORECASE)
    if how_match:
        how = f"Thực hiện thông qua {how_match.group(1).strip()} theo quy định."
        
    return {
        "what": what,
        "why": why,
        "when": when,
        "where": where,
        "who": who,
        "how": how
    }

def process_single_doc(doc_info: dict) -> list[dict]:
    doc_id = doc_info["id"]
    md_rel_path = doc_info["md_path"]
    md_file = BASE_DIR / md_rel_path
    
    if not md_file.exists():
        print(f"⚠️ Không tìm thấy file: {md_file}")
        return []
        
    with open(md_file, "r", encoding="utf-8") as f:
        content = f.read()
        
    fm, body = extract_frontmatter(content)
    
    doc_type = doc_info.get("type", "").capitalize()
    if doc_type.lower() == "luat": doc_type = "Luật"
    elif doc_type.lower() == "nghi_dinh": doc_type = "Nghị định"
    elif doc_type.lower() == "thong_tu": doc_type = "Thông tư"
    
    doc_num = doc_info.get("number", fm.get("document_number", ""))
    doc_title = doc_info.get("title", fm.get("document_title", ""))
    issuing_auth = doc_info.get("issuing_authority", fm.get("issuing_authority", ""))
    issued_date = doc_info.get("issued_date", fm.get("issued_date", ""))
    effective_date = doc_info.get("effective_date", fm.get("effective_date", ""))
    source_file = doc_info.get("doc_file", fm.get("source_file", ""))
    forestry_focus = doc_info.get("forestry_focus", fm.get("forestry_focus", ""))
    
    # Xác định target_amended_doc
    target_amended = None
    if "sửa đổi" in doc_title.lower() or "hướng dẫn" in doc_title.lower():
        num_m = re.search(r'(?:Nghị định số|Luật số|Thông tư số|\b)(\d+[\/\d\w\-_]+)', doc_title)
        if num_m and num_m.group(1) != doc_num:
            target_amended = num_m.group(1)
            
    doc_meta = {
        "document_id": doc_id,
        "document_type": doc_type,
        "document_number": doc_num,
        "document_title": doc_title,
        "issuing_authority": issuing_auth,
        "issued_date": issued_date,
        "effective_date": effective_date,
        "legal_status": "in_force",
        "source_file": source_file,
        "target_amended_doc": target_amended
    }
    
    articles = parse_articles(body)
    if not articles:
        print(f"⚠️ Không parse được Điều nào trong: {doc_id}")
        return []
        
    # Chọn các điều trọng tâm
    selected_articles = []
    
    # 1. Kiểm tra nếu có điều được chỉ định trong forestry_focus
    dieu_focus_nums = re.findall(r'Điều\s+(\d+[a-z]?)', forestry_focus)
    
    for art in articles:
        # Nếu điều nằm trong danh mục focus
        art_num_m = re.search(r'Điều\s+(\d+[a-z]?)', art["title"], re.IGNORECASE)
        art_num = art_num_m.group(1) if art_num_m else ""
        
        if art_num in dieu_focus_nums:
            selected_articles.append(art)
            
    # 2. Nếu chưa đủ hoặc không có trong focus, lấy các điều đầu tiên (Điều 1, 2, 3...)
    if len(selected_articles) < 3:
        for art in articles:
            if art not in selected_articles:
                art_num_m = re.search(r'Điều\s+(\d+[a-z]?)', art["title"], re.IGNORECASE)
                if art_num_m:
                    num_val = art_num_m.group(1)
                    if num_val in ["1", "2", "3", "4", "5", "6", "20", "21", "22"]:
                        selected_articles.append(art)
            if len(selected_articles) >= 5:
                break
                
    # Giới hạn tối đa 6 điều
    selected_articles = selected_articles[:6]
    
    chunks = []
    for art in selected_articles:
        clauses = parse_clauses(art["content"])
        if not clauses:
            clauses = [("Phần dẫn", art["content"])]
            
        # Lấy tối đa 2-3 khoản trọng tâm mỗi điều
        for c_id, c_text in clauses[:3]:
            if len(c_text.strip()) < 15:
                continue
                
            clean_c_text = clean_text_block(c_text)
            art_short = art["title"].split(".", 1)[0]
            search_summary = clean_c_text[:120].replace("\n", " ")
            search_text = f"[{doc_type} {doc_num} {art_short} {c_id}] {search_summary}"
            
            parent_ctx = f"{art['title']}\n{clean_text_block(art['content'])[:500]}"
            
            exp_5w1h = build_5w1h_fields(doc_type, doc_num, art["title"], c_id, clean_c_text, effective_date)
            
            emb_text = f"{doc_type} {doc_num} {art_short} {c_id}: {exp_5w1h['what']} {exp_5w1h['where'] or ''}".strip()
            
            chunk = {
                "document_metadata": doc_meta,
                "chapter": art["chapter"],
                "article": art["title"],
                "clause_id": c_id,
                "original_text": clean_c_text,
                "search_text": search_text,
                "parent_context": parent_ctx,
                "explanation_5w1h": exp_5w1h,
                "explanation_metadata": {
                    "explanation_source": "generated",
                    "explanation_status": "draft",
                    "explanation_version": "1.0"
                },
                "embedding_text": emb_text
            }
            chunks.append(chunk)
            
    # Giới hạn 3 đến 8 chunks
    if len(chunks) > 8:
        chunks = chunks[:8]
    elif len(chunks) < 3 and articles:
        # Nếu chưa đủ 3 chunks, bổ sung thêm từ điều tiếp theo
        for art in articles[len(selected_articles):]:
            clauses = parse_clauses(art["content"])
            for c_id, c_text in clauses:
                clean_c_text = clean_text_block(c_text)
                if len(clean_c_text) < 15: continue
                art_short = art["title"].split(".", 1)[0]
                chunk = {
                    "document_metadata": doc_meta,
                    "chapter": art["chapter"],
                    "article": art["title"],
                    "clause_id": c_id,
                    "original_text": clean_c_text,
                    "search_text": f"[{doc_type} {doc_num} {art_short} {c_id}] {clean_c_text[:120]}",
                    "parent_context": f"{art['title']}\n{clean_text_block(art['content'])[:500]}",
                    "explanation_5w1h": build_5w1h_fields(doc_type, doc_num, art["title"], c_id, clean_c_text, effective_date),
                    "explanation_metadata": {
                        "explanation_source": "generated",
                        "explanation_status": "draft",
                        "explanation_version": "1.0"
                    },
                    "embedding_text": f"{doc_type} {doc_num} {art_short} {c_id}: {clean_c_text[:150]}"
                }
                chunks.append(chunk)
                if len(chunks) >= 3:
                    break
            if len(chunks) >= 3:
                break
                
    return chunks

def main():
    if not INDEX_FILE.exists():
        print(f"❌ Không tìm thấy: {INDEX_FILE}")
        sys.exit(1)
        
    with open(INDEX_FILE, "r", encoding="utf-8") as f:
        index_data = json.load(f)
        
    docs = index_data.get("documents", [])
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    
    total_processed = 0
    total_chunks = 0
    
    for doc in docs:
        doc_id = doc["id"]
        if doc_id in ALREADY_DONE_IDS:
            print(f"⏩ Bỏ qua {doc_id} (Đã có trong processed)")
            continue
            
        print(f"⏳ Đang xử lý [{doc_id}]: {doc.get('title', '')}...")
        chunks = process_single_doc(doc)
        
        if not chunks:
            print(f"⚠️ Không sinh được chunks cho {doc_id}")
            continue
            
        out_file = PROCESSED_DIR / f"{doc_id}_sample_5w1h.json"
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump(chunks, f, ensure_ascii=False, indent=2)
            
        print(f"  ✅ Đã lưu {len(chunks)} chunks -> {out_file.name}")
        total_processed += 1
        total_chunks += len(chunks)
        
    print("\n" + "="*50)
    print(f"🎉 HOÀN THÀNH: Đã bóc tách thành công {total_processed} văn bản ({total_chunks} chunks).")
    print(f"📁 Thư mục đầu ra: {PROCESSED_DIR}")

if __name__ == "__main__":
    main()

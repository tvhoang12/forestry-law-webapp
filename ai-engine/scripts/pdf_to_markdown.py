import fitz  # PyMuPDF
import re

def extract_and_clean_pdf(pdf_path, md_path):
    print(f"⏳ Đang đọc và làm sạch file PDF: {pdf_path}...")
    doc = fitz.open(pdf_path)
    raw_text = ""
    for page in doc:
        raw_text += page.get_text() + "\n"

    # 1. LÀM SẠCH RÁC TỪ BẢN SCAN/OCR (Đã cập nhật cho VBHN 2026)
    text = re.sub(r'\\s*', '', raw_text) # Xóa thẻ 
    text = re.sub(r'--- PAGE \d+ ---', '', text) # Xóa thẻ --- PAGE X ---
    text = re.sub(r'CÔNG BÁO/Số 198/Ngày 10-04-2026', '', text) # Xóa tiêu đề lặp lại
    text = re.sub(r'^\s*\d+\s*$', '', text, flags=re.MULTILINE) # Xóa số trang đứng lẻ loi

    # 2. XỬ LÝ NỐI DÒNG (BROKEN LINES)
    lines = text.split('\n')
    merged_lines = []
    temp_line = ""

    # Regex nhận diện Chương, Mục, và Điều (bao gồm cả Điều có chữ cái như Điều 9a)
    heading_pattern = r'^(Chương\s+[IVXLCDM]+|Điều\s+\d+[a-z]?\.|Mục\s+\d+)'

    for line in lines:
        line = line.strip()
        if not line: continue

        # Nếu là dòng tiêu đề (Chương, Điều, Mục) thì ngắt dòng
        if re.match(heading_pattern, line, re.IGNORECASE):
            if temp_line:
                merged_lines.append(temp_line)
            merged_lines.append(line)
            temp_line = ""
            continue

        if temp_line:
            # Nếu dòng trước không kết thúc bằng dấu câu ngắt ý, nối dòng hiện tại lên
            if not re.search(r'[.;:]$', temp_line):
                temp_line += " " + line
            else:
                merged_lines.append(temp_line)
                temp_line = line
        else:
            temp_line = line

    if temp_line: merged_lines.append(temp_line)

    # 3. GẮN THẺ MARKDOWN
    md_lines = []
    for line in merged_lines:
        if re.match(r'^Chương\s+[IVXLCDM]+', line, re.IGNORECASE):
            md_lines.append(f"\n# {line.upper()}")
        elif re.match(r'^Điều\s+\d+[a-z]?\.', line, re.IGNORECASE):
            md_lines.append(f"\n## {line}")
        elif re.match(r'^Mục\s+\d+', line, re.IGNORECASE):
            md_lines.append(f"\n### {line}") # Giữ lại Mục làm Heading 3 nhưng không ảnh hưởng lúc cắt chunk
        else:
            md_lines.append(line)

    # 4. LƯU RA FILE MD
    with open(md_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(md_lines))
    print(f"✅ Đã lưu file Markdown tại: {md_path}")

if __name__ == "__main__":
    # Điền tên file pdf chuẩn xác của bạn vào đây
    extract_and_clean_pdf("/Users/nguyenkhiem/Downloads/2026_198_68_VBHN-VPQH.pdf", "luatlamnghiep_2026.md")
"""Hậu xử lý do_an.docx sau pandoc.

- Thay dấu @@SECTION_BREAK@@ (do docx.lua đặt trước MỞ ĐẦU) bằng ngắt section:
  phần đầu đánh số trang i, ii, iii; từ MỞ ĐẦU đánh 1, 2, 3.
- Thay dấu @@COVER_BREAK@@ bằng ngắt section: trang bìa không header, footer, số trang.
- Header phần thân có tên chương bên phải; footer có họ tên sinh viên, lớp bên trái.
- Bật updateFields để Word hỏi cập nhật mục lục, danh mục khi mở file.

Dùng: python postprocess.py do_an.docx
"""
import re
import shutil
import sys
import tempfile
import zipfile

path = sys.argv[1]
MARKER = "<w:p><w:r><w:t>@@SECTION_BREAK@@</w:t></w:r></w:p>"


def with_pgnum(sectpr, fmt):
    sectpr = re.sub(r"<w:pgNumType[^>]*/>", "", sectpr)
    tag = f'<w:pgNumType w:fmt="{fmt}" w:start="1"/>'
    for anchor in ("<w:cols", "<w:formProt", "<w:vAlign", "<w:noEndnote",
                   "<w:titlePg", "<w:textDirection", "<w:bidi", "<w:rtlGutter",
                   "<w:docGrid", "</w:sectPr>"):
        i = sectpr.find(anchor)
        if i != -1:
            return sectpr[:i] + tag + sectpr[i:]
    return sectpr


with zipfile.ZipFile(path) as z:
    parts = {n: z.read(n) for n in z.namelist()}

doc = parts["word/document.xml"].decode("utf-8")
m = list(re.finditer(r"<w:sectPr\b.*?</w:sectPr>", doc, re.S))
if not m:
    sys.exit("Không tìm thấy sectPr cuối tài liệu")
body = m[-1]
body_sect = body.group(0)

# Header riêng cho phần đầu: "Báo cáo đồ án tốt nghiệp Đại học" (theo do_an_fixed).
FRONT_HEADER_TEXT = "Báo cáo đồ án tốt nghiệp Đại học"
hdr_ref = re.search(r'<w:headerReference[^>]*w:type="default"[^>]*/>', body_sect)
rid = re.search(r'r:id="(\w+)"', hdr_ref.group(0)).group(1) if hdr_ref else None
front_hdr_ref = None
if rid:
    rels = parts["word/_rels/document.xml.rels"].decode("utf-8")
    target = re.search(r'<Relationship[^>]*Id="%s"[^>]*>' % rid, rels).group(0)
    target = re.search(r'Target="([^"]+)"', target).group(1)
    hdr_xml = parts["word/" + target].decode("utf-8")
    new_name = "header_front.xml"
    parts["word/" + new_name] = hdr_xml.replace("Đồ án tốt nghiệp Đại học", FRONT_HEADER_TEXT).encode("utf-8")
    rels = rels.replace("</Relationships>",
        '<Relationship Id="rIdFrontHdr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="%s"/></Relationships>' % new_name)
    parts["word/_rels/document.xml.rels"] = rels.encode("utf-8")
    ct = parts["[Content_Types].xml"].decode("utf-8")
    ct = ct.replace("</Types>",
        '<Override PartName="/word/%s" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>' % new_name)
    parts["[Content_Types].xml"] = ct.encode("utf-8")
    front_hdr_ref = (hdr_ref.group(0), hdr_ref.group(0).replace('r:id="%s"' % rid, 'r:id="rIdFrontHdr"'))
    # Header phần thân: bên phải là số và tên chương (STYLEREF lấy tiêu đề Heading 1 gần nhất).
    chuong = ('<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="20"/></w:rPr>'
              '<w:fldChar w:fldCharType="begin"/></w:r>'
              '<w:r><w:instrText xml:space="preserve"> STYLEREF "Heading 1" </w:instrText></w:r>'
              '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
              '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="20"/></w:rPr><w:t></w:t></w:r>'
              '<w:r><w:fldChar w:fldCharType="end"/></w:r>')
    body_hdr = hdr_xml.replace("<w:tab/></w:r></w:p>", "<w:tab/></w:r>" + chuong + "</w:p>", 1)
    if body_hdr == hdr_xml:
        print("CẢNH BÁO: không thêm được tên chương vào header")
    parts["word/" + target] = body_hdr.encode("utf-8")

# Footer: bên trái họ tên sinh viên và lớp, bên phải số trang.
FOOTER_TEXT = "Trần Văn Hoàng, Nguyễn Minh Khiêm, Nguyễn Hoàng Nguyên – Lớp E22HTTT"
ftr_ref = re.search(r'<w:footerReference[^>]*w:type="default"[^>]*/>', body_sect)
if ftr_ref:
    frid = re.search(r'r:id="(\w+)"', ftr_ref.group(0)).group(1)
    rels = parts["word/_rels/document.xml.rels"].decode("utf-8")
    ftarget = re.search(r'<Relationship[^>]*Id="%s"[^>]*>' % frid, rels).group(0)
    ftarget = re.search(r'Target="([^"]+)"', ftarget).group(1)
    ftr_xml = parts["word/" + ftarget].decode("utf-8")
    new_ftr = ftr_xml.replace('<w:sz w:val="22"/></w:rPr><w:tab/>', '<w:sz w:val="22"/></w:rPr><w:t>%s</w:t><w:tab/>' % FOOTER_TEXT, 1)
    if new_ftr == ftr_xml:
        print("CẢNH BÁO: không thêm được họ tên vào footer")
    parts["word/" + ftarget] = new_ftr.encode("utf-8")

if MARKER in doc:
    front = with_pgnum(body_sect, "lowerRoman")
    if front_hdr_ref:
        front = front.replace(front_hdr_ref[0], front_hdr_ref[1])
    front = re.sub(r"<w:type [^>]*/>", "", front)
    doc = doc.replace(MARKER, f"<w:p><w:pPr>{front}</w:pPr></w:p>", 1)
    body_new = with_pgnum(body_sect, "decimal")
    i = doc.rfind(body_sect)
    doc = doc[:i] + body_new + doc[i + len(body_sect):]
else:
    print("CẢNH BÁO: không thấy dấu ngắt section trước MỞ ĐẦU")

# Trang bìa là section riêng, không header, footer và số trang; phần đầu đánh số i từ trang sau bìa.
COVER = "<w:p><w:r><w:t>@@COVER_BREAK@@</w:t></w:r></w:p>"
if COVER in doc:
    cover = re.sub(r"<w:(header|footer)Reference[^>]*/>", "", body_sect)
    cover = re.sub(r"<w:pgNumType[^>]*/>", "", cover)
    cover = re.sub(r"<w:type [^>]*/>", "", cover)
    cover = re.sub(r"<w:titlePg[^>]*/>", "", cover)
    doc = doc.replace(COVER, f"<w:p><w:pPr>{cover}</w:pPr></w:p>", 1)
else:
    print("CẢNH BÁO: không thấy dấu ngắt section sau trang bìa")

# Khối ::: ngang (docx.lua đặt dấu đầu, cuối). Một sectPr trong đoạn văn kết thúc section chứa nó, nên:
# dấu đầu -> sectPr dọc (kết thúc phần dọc phía trước), dấu cuối -> sectPr ngang (kết thúc trang ngang).
# Trang ngang: A4 xoay, lề trên 3 cm (phía gáy khi đóng quyển), ba lề còn lại 2 cm.
NGANG_BAT_DAU = "<w:p><w:r><w:t>@@NGANG_BAT_DAU@@</w:t></w:r></w:p>"
NGANG_KET_THUC = "<w:p><w:r><w:t>@@NGANG_KET_THUC@@</w:t></w:r></w:p>"
body_sect = list(re.finditer(r"<w:sectPr\b.*?</w:sectPr>", doc, re.S))[-1].group(0)
portrait = re.sub(r'\s*w:start="\d+"', "", body_sect)
landscape = re.sub(r"<w:pgSz[^>]*/>", '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape" />', portrait)
landscape = re.sub(r"<w:pgMar[^>]*/>",
                   '<w:pgMar w:top="1701" w:bottom="1134" w:right="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0" />',
                   landscape)
n_ngang = doc.count(NGANG_BAT_DAU)
if n_ngang != doc.count(NGANG_KET_THUC):
    sys.exit("Số dấu đầu và cuối khối ::: ngang không bằng nhau")
doc = doc.replace(NGANG_BAT_DAU, f"<w:p><w:pPr>{portrait}</w:pPr></w:p>")
doc = doc.replace(NGANG_KET_THUC, f"<w:p><w:pPr>{landscape}</w:pPr></w:p>")
if n_ngang:
    # Chỉ section đầu tiên đánh số thập phân bắt đầu lại từ 1 (tại MỞ ĐẦU); các section sau đánh số tiếp.
    seen_decimal = False
    def fix_start(m):
        global seen_decimal
        s = m.group(0)
        if 'w:fmt="decimal"' not in s:
            return s
        s = re.sub(r'(<w:pgNumType w:fmt="decimal")[^/]*/>', r"\1/>", s)
        if not seen_decimal:
            s = s.replace('<w:pgNumType w:fmt="decimal"/>', '<w:pgNumType w:fmt="decimal" w:start="1"/>')
            seen_decimal = True
        return s
    doc = re.sub(r"<w:sectPr\b.*?</w:sectPr>", fix_start, doc, flags=re.S)
    print(f"Đã đặt {n_ngang} khối trang ngang")

parts["word/document.xml"] = doc.encode("utf-8")

settings = parts["word/settings.xml"].decode("utf-8")
if "updateFields" not in settings:
    # Theo thứ tự schema CT_Settings, updateFields đứng trước các phần tử sau.
    tag = '<w:updateFields w:val="true"/>'
    for anchor in ("<w:hdrShapeDefaults", "<w:footnotePr", "<w:endnotePr", "<w:compat",
                   "<w:docVars", "<w:rsids", "<m:mathPr", "<w:attachedSchema",
                   "<w:themeFontLang", "<w:clrSchemeMapping", "<w:doNotIncludeSubdocsInStats",
                   "<w:doNotAutoCompressPictures", "<w:forceUpgrade", "<w:captions",
                   "<w:readModeInkLockDown", "<w:smartTagType", "<sl:schemaLibrary",
                   "<w:shapeDefaults", "<w:doNotEmbedSmartTags", "<w:decimalSymbol",
                   "<w:listSeparator", "</w:settings>"):
        i = settings.find(anchor)
        if i != -1:
            settings = settings[:i] + tag + settings[i:]
            break
parts["word/settings.xml"] = settings.encode("utf-8")

tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".docx")
tmp.close()
with zipfile.ZipFile(tmp.name, "w", zipfile.ZIP_DEFLATED) as z:
    for n, data in parts.items():
        z.writestr(n, data)
shutil.move(tmp.name, path)
print("Đã hậu xử lý", path)

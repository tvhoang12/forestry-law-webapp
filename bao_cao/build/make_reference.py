"""Tạo file mẫu style mau.docx cho pandoc theo QĐ4228 (xem .thesis/profile.md).

Dùng: python make_reference.py <reference.docx gốc của pandoc> <mau.docx>
Bản gốc lấy bằng: pandoc -o goc.docx --print-default-data-file reference.docx
"""
import sys

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT  # noqa: F401
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

FONT = "Times New Roman"
BLACK = RGBColor(0, 0, 0)

src, dst = sys.argv[1], sys.argv[2]
doc = Document(src)
styles = doc.styles


def set_font(style, size=13, bold=None, italic=None, name=FONT):
    f = style.font
    f.name = name
    f.size = Pt(size)
    f.color.rgb = BLACK
    if bold is not None:
        f.bold = bold
    if italic is not None:
        f.italic = italic
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), name)
    for attr in ("w:asciiTheme", "w:hAnsiTheme", "w:cstheme", "w:eastAsiaTheme"):
        if rfonts.get(qn(attr)) is not None:
            del rfonts.attrib[qn(attr)]


def set_par(style, align=None, before=3, after=3, line=1.2, first_indent=None,
            page_break=None, keep_next=None):
    pf = style.paragraph_format
    if align is not None:
        pf.alignment = align
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if first_indent is not None:
        pf.first_line_indent = first_indent
    if page_break is not None:
        pf.page_break_before = page_break
    if keep_next is not None:
        pf.keep_with_next = keep_next


def get(name):
    for s in styles:
        if s.name == name:
            return s
    return None


# Văn bản thường: căn đều, Times New Roman 13, giãn dòng 1,2, trước/sau 3 pt.
for name in ("Normal", "Body Text", "First Paragraph", "Compact", "Block Text"):
    s = get(name)
    if s is not None:
        set_font(s)
        set_par(s, align=WD_ALIGN_PARAGRAPH.JUSTIFY)

# Tiêu đề chương: in hoa (đã viết hoa trong nguồn), đậm, 14, giữa, sang trang mới.
h1 = get("Heading 1")
set_font(h1, size=14, bold=True)
set_par(h1, align=WD_ALIGN_PARAGRAPH.CENTER, before=0, after=12,
        page_break=True, keep_next=True)
# Tiêu đề mục: đậm, 13, trái.
for name, italic in (("Heading 2", False), ("Heading 3", False), ("Heading 4", True)):
    s = get(name)
    if s is not None:
        set_font(s, size=13, bold=True, italic=italic)
        set_par(s, align=WD_ALIGN_PARAGRAPH.LEFT, before=6, after=3, keep_next=True)

for name in ("Title", "Subtitle", "Author", "Date", "Abstract"):
    s = get(name)
    if s is not None:
        set_font(s, size=14, bold=True)

# Chú thích hình, bảng, đoạn mã: giữa, 12.
for name in ("Caption", "Image Caption", "Table Caption"):
    s = get(name)
    if s is not None:
        set_font(s, size=12, bold=False, italic=True)
        set_par(s, align=WD_ALIGN_PARAGRAPH.CENTER, before=3, after=6)
s = get("Table Caption")
if s is not None:
    s.paragraph_format.keep_with_next = True
for name in ("Figure", "Captioned Figure"):
    s = get(name)
    if s is not None:
        set_par(s, align=WD_ALIGN_PARAGRAPH.CENTER, keep_next=True)

# Mã nguồn.
for name in ("Source Code", "Verbatim Char"):
    s = get(name)
    if s is not None:
        set_font(s, size=10, name="Consolas")
s = get("Source Code")
if s is not None:
    set_par(s, align=WD_ALIGN_PARAGRAPH.LEFT, before=0, after=0, line=1.0)

for name in ("Hyperlink",):
    s = get(name)
    if s is not None:
        s.font.color.rgb = BLACK
        s.font.underline = False

# Bảng: kẻ khung đơn.
tbl = get("Table")
if tbl is not None:
    tblPr = tbl.element.find(qn("w:tblPr"))
    if tblPr is None:
        tblPr = OxmlElement("w:tblPr")
        tbl.element.append(tblPr)
    old = tblPr.find(qn("w:tblBorders"))
    if old is not None:
        tblPr.remove(old)
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement(f"w:{edge}")
        e.set(qn("w:val"), "single")
        e.set(qn("w:sz"), "4")
        e.set(qn("w:space"), "0")
        e.set(qn("w:color"), "000000")
        borders.append(e)
    tblPr.append(borders)
    set_font(tbl, size=12)

# Trang: A4, lề trên 2, dưới 2, phải 2, trái 3 cm; header, footer 1 cm.
sec = doc.sections[0]
sec.start_type = WD_SECTION.NEW_PAGE
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin = sec.bottom_margin = sec.right_margin = Cm(2)
sec.left_margin = Cm(3)
sec.header_distance = sec.footer_distance = Cm(1)
text_width = Cm(21 - 3 - 2)


def add_field(par, instr):
    def run_with(child):
        r = OxmlElement("w:r")
        r.append(child)
        par._p.append(r)
    b = OxmlElement("w:fldChar"); b.set(qn("w:fldCharType"), "begin"); run_with(b)
    it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve"); it.text = f" {instr} "; run_with(it)
    s_ = OxmlElement("w:fldChar"); s_.set(qn("w:fldCharType"), "separate"); run_with(s_)
    t = OxmlElement("w:t"); t.text = "1"; run_with(t)
    e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), "end"); run_with(e)


def two_sided(par, left_text, right_field=None, right_text=None):
    par.paragraph_format.tab_stops.add_tab_stop(text_width, WD_TAB_ALIGNMENT.RIGHT)
    par.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = par.add_run(left_text + "\t")
    r.font.name, r.font.size, r.italic = FONT, Pt(11), True
    if right_text:
        r2 = par.add_run(right_text)
        r2.font.name, r2.font.size = FONT, Pt(11)
    if right_field:
        add_field(par, right_field)


# Header: chỉ có "Đồ án tốt nghiệp Đại học" bên trái (theo do_an_fixed). Footer: số trang bên phải.
hp = sec.header.paragraphs[0]
hp.text = ""
two_sided(hp, "Đồ án tốt nghiệp Đại học")
fp = sec.footer.paragraphs[0]
fp.text = ""
two_sided(fp, "", right_field="PAGE")

# Kiểu riêng cho trang bìa và chữ ký (dùng bằng khối ::: {custom-style="..."} trong 00_phan_dau.md).
from docx.enum.style import WD_STYLE_TYPE
for name, align, before in (("Bia Giua", WD_ALIGN_PARAGRAPH.CENTER, 0),
                            ("Bia Cuoi", WD_ALIGN_PARAGRAPH.CENTER, 90),
                            ("Ky Ten", WD_ALIGN_PARAGRAPH.RIGHT, 0)):
    st = styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
    st.base_style = get("Normal")
    set_font(st)
    set_par(st, align=align, before=before, after=6 if name != "Bia Cuoi" else 0)

doc.save(dst)
print("Đã tạo", dst)

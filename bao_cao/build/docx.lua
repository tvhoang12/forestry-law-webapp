-- Bộ lọc Lua cho bản DOCX, chạy SAU pandoc-crossref.
-- 1. Trích dẫn [@key] -> [n], n lấy từ danh mục chia nhóm trong 08_tai_lieu_tham_khao.md
--    (mỗi mục "[n] ..." có ghi chú <!-- key --> ngay sau). Cách (a) trong ghi chú của file 08.
-- 2. Ảnh hinh/out/*.svg -> *.png để Word hiển thị chắc chắn.
-- 3. Chèn trường Word cho MỤC LỤC, DANH MỤC CÁC BẢNG, DANH MỤC CÁC HÌNH VẼ.
-- 4. Đặt dấu ngắt section sau trang bìa và trước MỞ ĐẦU (postprocess.py thay bằng sectPr thật).
-- 5. Khối ::: ngang đặt trên trang xoay ngang (xem hàm Div).

local REF_FILE = '08_tai_lieu_tham_khao.md'

local function load_ref_numbers()
  local f = io.open(REF_FILE, 'r')
  if not f then error('Không mở được ' .. REF_FILE) end
  local text = f:read('a')
  f:close()
  local map, pending = {}, nil
  for line in text:gmatch('[^\n]*') do
    local n = line:match('^%[(%d+)%]')
    if n then pending = n end
    local key = line:match('^<!%-%-%s*([%w_:%-]+)%s*%-%->%s*$')
    if key and pending then
      map[key] = pending
      pending = nil
    end
  end
  return map
end

local refnum = load_ref_numbers()
local missing = {}

local function file_exists(p)
  local f = io.open(p, 'r')
  if f then f:close() return true end
  return false
end

function Cite(el)
  local parts = {}
  for _, c in ipairs(el.citations) do
    local n = refnum[c.id]
    if not n then
      missing[c.id] = true
      n = '?' .. c.id
    end
    local s = n
    if c.suffix and #c.suffix > 0 then
      s = s .. pandoc.utils.stringify(c.suffix)
    end
    table.insert(parts, '[' .. s .. ']')
  end
  return pandoc.Str(table.concat(parts, ', '))
end

function Image(el)
  local png = el.src:gsub('%.svg$', '.png')
  if png ~= el.src and file_exists(png) then
    el.src = png
  end
  return el
end

local function field(instr, placeholder)
  return pandoc.RawBlock('openxml',
    '<w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>' ..
    '<w:r><w:instrText xml:space="preserve"> ' .. instr .. ' </w:instrText></w:r>' ..
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' ..
    '<w:r><w:t>' .. placeholder .. '</w:t></w:r>' ..
    '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>')
end

local FIELDS = {
  ['MỤC LỤC'] = { 'TOC \\o "1-3" \\h \\z \\u', 'Nhấn chuột phải, chọn Update Field để cập nhật mục lục.' },
  ['DANH MỤC CÁC BẢNG'] = { 'TOC \\h \\z \\t "Table Caption,1"', 'Nhấn chuột phải, chọn Update Field để cập nhật danh mục bảng.' },
  ['DANH MỤC CÁC HÌNH VẼ'] = { 'TOC \\h \\z \\t "Image Caption,1"', 'Nhấn chuột phải, chọn Update Field để cập nhật danh mục hình.' },
}

function Pandoc(doc)
  local out = {}
  local cover_done = false
  for _, b in ipairs(doc.blocks) do
    if b.t == 'Header' and b.level == 1 and not cover_done then
      table.insert(out, pandoc.RawBlock('openxml',
        '<w:p><w:r><w:t>@@COVER_BREAK@@</w:t></w:r></w:p>'))
      cover_done = true
    end
    if b.t == 'Header' and b.level == 1 and b.identifier == 'sec:mo-dau' then
      table.insert(out, pandoc.RawBlock('openxml',
        '<w:p><w:r><w:t>@@SECTION_BREAK@@</w:t></w:r></w:p>'))
    end
    table.insert(out, b)
    if b.t == 'Header' and b.level == 1 then
      local f = FIELDS[pandoc.utils.stringify(b)]
      if f then table.insert(out, field(f[1], f[2])) end
    end
  end
  doc.blocks = out
  local keys = {}
  for k in pairs(missing) do table.insert(keys, k) end
  if #keys > 0 then
    io.stderr:write('CẢNH BÁO: khóa trích dẫn không có trong ' .. REF_FILE .. ': ' ..
      table.concat(keys, ', ') .. '\n')
  end
  return doc
end

-- 5. Khối ::: ngang ... ::: (hình rộng hoặc dài) được đặt trên trang A4 xoay ngang.
--    Đánh dấu đầu và cuối khối; postprocess.py thay bằng ngắt section dọc/ngang thật.
local function marker(text)
  return pandoc.RawBlock('openxml', '<w:p><w:r><w:t>' .. text .. '</w:t></w:r></w:p>')
end

function Div(el)
  if not el.classes:includes('ngang') then return nil end
  local out = { marker('@@NGANG_BAT_DAU@@') }
  for _, b in ipairs(el.content) do table.insert(out, b) end
  table.insert(out, marker('@@NGANG_KET_THUC@@'))
  return out
end

-- Cite/Image/Div chạy trước Pandoc (mặc định pandoc áp các hàm theo thứ tự kiểu phần tử).
return {
  { Cite = Cite, Image = Image, Div = Div },
  { Pandoc = Pandoc },
}

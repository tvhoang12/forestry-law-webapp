# Dựng toàn bộ bao_cao/*.md thành một file bao_cao/do_an.docx.
# Chạy: powershell -ExecutionPolicy Bypass -File bao_cao\build\build.ps1
# Công cụ (cài cấp người dùng): %LOCALAPPDATA%\Programs\pandoc\ gồm pandoc.exe 3.14,
# pandoc-crossref.exe 0.3.26 và venv Python có python-docx. Đổi bằng biến môi trường PANDOC_TOOLS.
$ErrorActionPreference = 'Stop'

$tools = $env:PANDOC_TOOLS
if (-not $tools) { $tools = Join-Path $env:LOCALAPPDATA 'Programs\pandoc' }
$pandoc   = Join-Path $tools 'pandoc.exe'
$crossref = Join-Path $tools 'pandoc-crossref.exe'
$python   = Join-Path $tools 'venv\Scripts\python.exe'
foreach ($t in $pandoc, $crossref, $python) {
    if (-not (Test-Path $t)) { throw "Thiếu công cụ: $t" }
}

$buildDir = $PSScriptRoot
$baoCao   = Split-Path $buildDir -Parent
$out      = $env:DO_AN_OUT   # đặt khi do_an.docx đang mở trong Word/LibreOffice và bị khóa
if (-not $out) { $out = Join-Path $baoCao 'do_an.docx' }
$mau      = Join-Path $buildDir 'mau.docx'

Push-Location $baoCao
try {
    # 1. File mẫu style (tạo lại mỗi lần để đồng bộ với make_reference.py).
    $goc = Join-Path $buildDir 'goc.docx'
    & $pandoc -o $goc --print-default-data-file reference.docx
    & $python (Join-Path $buildDir 'make_reference.py') $goc $mau
    if ($LASTEXITCODE) { throw 'make_reference.py lỗi' }
    Remove-Item $goc

    # 2. Các chương theo thứ tự tên file 00_ ... 09_.
    $files = Get-ChildItem -File -Filter '*.md' | Where-Object { $_.Name -match '^\d\d_' } | Sort-Object Name | ForEach-Object Name
    Write-Host "Ghép $($files.Count) file:" ($files -join ', ')

    & $pandoc @files `
        --metadata-file metadata.yaml `
        --from markdown `
        --filter $crossref `
        --lua-filter (Join-Path $buildDir 'docx.lua') `
        --reference-doc $mau `
        --resource-path . `
        -o $out
    if ($LASTEXITCODE) { throw 'pandoc lỗi' }

    # 3. Ngắt section, số trang La Mã cho phần đầu, bật cập nhật trường.
    & $python (Join-Path $buildDir 'postprocess.py') $out
    if ($LASTEXITCODE) { throw 'postprocess.py lỗi' }
    Write-Host "Xong: $out"
}
finally { Pop-Location }

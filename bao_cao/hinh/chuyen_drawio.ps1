# Chuyen cac hinh PlantUML (bao_cao/hinh/src/*.puml) sang draw.io (bao_cao/hinh/drawio/*.drawio), giu bo cuc cua PlantUML.
# Chi chay khi can tao lai .drawio tu .puml: tu khi chuyen, .drawio la nguon chinh (docs/figures.md).
# Mac dinh khong ghi de file .drawio da co (co the da sua tay); them -Force de ghi de.
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/chuyen_drawio.ps1                 # moi hinh chua co .drawio
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/chuyen_drawio.ps1 -Only c3_tt_* -Force
# Can Java 21, Graphviz, plantuml.jar (bien moi truong PLANTUML_JAR), Python 3. Mang: hinh dung theme Visual Paradigm qua URL.
param([string]$Only = "*", [switch]$Force)
$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $here "src"
$dst = Join-Path $here "drawio"
$jar = $env:PLANTUML_JAR
if (-not $jar) { $jar = "C:\Users\hh950\tools\plantuml\plantuml.jar" }

$java = $null
$cmd = Get-Command java -ErrorAction SilentlyContinue
if ($cmd) { $java = $cmd.Source }
if (-not $java) {
  $java = Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Recurse -Filter java.exe -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $java) { throw "java not found. Install: winget install EclipseAdoptium.Temurin.21.JRE" }
if (-not (Test-Path $jar)) { throw "plantuml.jar not found at $jar. Set env PLANTUML_JAR." }
if (-not $env:GRAPHVIZ_DOT) {
  $dot = "C:\Program Files\Graphviz\bin\dot.exe"
  if (Test-Path $dot) { $env:GRAPHVIZ_DOT = $dot }
}

New-Item -ItemType Directory -Force $dst | Out-Null
$files = @(Get-ChildItem $src -Filter "$Only.puml" | Where-Object { $_.Name -ne "style.puml" -and $_.BaseName -ne "c3_lop_tong_quan" })   # tong quan: ve_lop_tong_quan.py
if (-not $Force) {
  $kept = @($files | Where-Object { Test-Path (Join-Path $dst ($_.BaseName + ".drawio")) })
  foreach ($k in $kept) { Write-Output "Giu nguyen (da co .drawio): $($k.BaseName)" }
  $files = @($files | Where-Object { -not (Test-Path (Join-Path $dst ($_.BaseName + ".drawio"))) })
}
if ($files.Count -eq 0) { Write-Output "Khong co hinh nao can chuyen."; exit 0 }

# SVG cua PlantUML chi dung lam dau vao, dat o thu muc tam.
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("puml2drawio_" + [guid]::NewGuid().ToString("N"))
$tmpSvg = Join-Path $tmp "svg"
$tmpSrc = Join-Path $tmp "src"
New-Item -ItemType Directory -Force $tmpSvg, $tmpSrc | Out-Null
try {
  $paths = [string[]]@($files | ForEach-Object { $_.FullName })
  & $java "-Djava.net.preferIPv4Stack=true" -jar $jar -charset UTF-8 -tsvg -o $tmpSvg $paths
  if ($LASTEXITCODE -ne 0) { throw "PlantUML failed while building SVG." }
  foreach ($f in $files) { Copy-Item $f.FullName $tmpSrc }
  $env:PYTHONIOENCODING = "utf-8"
  & python -I (Join-Path $here "puml2drawio.py") --all $tmpSvg $tmpSrc $dst
  if ($LASTEXITCODE -ne 0) { throw "puml2drawio.py failed." }
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
Write-Output "Hinh ghi 'stencil=' co phan tu ve bang shape tu do; 'text=' la so khoi chu dung rieng: nen xem lai bang mat."

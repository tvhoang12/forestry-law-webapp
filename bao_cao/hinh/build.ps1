# Build every PlantUML figure in bao_cao/hinh/src into bao_cao/hinh/out (SVG to insert, PNG 300 dpi to preview),
# then report, for each figure, the width to use in the Markdown and the printed text size.
# Conventions: docs/figures.md. Usage:
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1            # all figures
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1 -Only c3_*  # some figures
# Needs Java 21, Graphviz, plantuml.jar (path in env PLANTUML_JAR). Network: ERD figures include the Visual Paradigm theme by URL (IPv4 forced for Java).
param([string]$Only = "*")
$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $here "src"
$out = Join-Path $here "out"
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

New-Item -ItemType Directory -Force $out | Out-Null
$files = @(Get-ChildItem $src -Filter "$Only.puml" | Where-Object { $_.Name -ne "style.puml" })
if ($files.Count -eq 0) { Write-Output "No figure to build."; exit 0 }
$paths = [string[]]@($files | ForEach-Object { $_.FullName })

& $java "-Djava.net.preferIPv4Stack=true" -jar $jar -charset UTF-8 -tsvg -o $out $paths
if ($LASTEXITCODE -ne 0) { throw "PlantUML failed while building SVG." }
# PLANTUML_LIMIT_SIZE: PNG mac dinh bi cat o 4096 px; hinh tuan tu lon o 300 dpi rong toi khoang 7000 px.
& $java "-Djava.net.preferIPv4Stack=true" "-DPLANTUML_LIMIT_SIZE=16384" -Xmx2g -jar $jar -charset UTF-8 -tpng "-Sdpi=300" -o $out $paths
if ($LASTEXITCODE -ne 0) { throw "PlantUML failed while building PNG." }

# Printed size: 1 PlantUML unit is inserted as 1 pt, so the 10 pt font of style.puml prints at 10 pt.
# A figure larger than the text area is shrunk to fit it; its text should stay >= 8 pt.
# Portrait text area: 16 x 25.7 cm, minus about 2 cm for the caption. Landscape page (block ::: ngang,
# see bao_cao/build/postprocess.py): 25.7 x 16 cm, minus the caption. A figure goes landscape only when that gives larger text.
$textWidthCm = 16.0
$textHeightCm = 23.5
$landWidthCm = 25.7
$landHeightCm = 14.0
$fontUnits = 10.0
$minPt = 8.0
$rows = @()
foreach ($f in $files) {
  $svg = Join-Path $out ($f.BaseName + ".svg")
  if (-not (Test-Path $svg)) { $rows += [pscustomobject]@{ Figure = $f.BaseName; NaturalCm = "?"; InsertCm = "?"; TextPt = "?"; Check = "no SVG" }; continue }
  $head = Get-Content $svg -Raw -Encoding UTF8
  $m = [regex]::Match($head, 'viewBox="0 0 ([0-9.]+) ([0-9.]+)"')
  if (-not $m.Success) { $rows += [pscustomobject]@{ Figure = $f.BaseName; NaturalCm = "?"; InsertCm = "?"; TextPt = "?"; Check = "no viewBox" }; continue }
  $w = [double]$m.Groups[1].Value
  $h = [double]$m.Groups[2].Value
  $naturalCm = $w * 2.54 / 72.0
  $naturalHCm = $h * 2.54 / 72.0
  # Font size actually used in the SVG (most frequent font-size); style.puml gives 10, the Visual Paradigm theme gives 13-14.
  $sizes = [regex]::Matches($head, 'font-size="([0-9.]+)"') | ForEach-Object { [double]$_.Groups[1].Value }
  $fontUnits = 10.0
  if ($sizes) { $fontUnits = ($sizes | Group-Object | Sort-Object Count -Descending | Select-Object -First 1).Name -as [double] }
  # Scale that fits the figure into a portrait page and into a landscape page (never enlarged).
  $scaleDoc = [Math]::Min(1.0, [Math]::Min($textWidthCm / $naturalCm, $textHeightCm / $naturalHCm))
  $scaleNgang = [Math]::Min(1.0, [Math]::Min($landWidthCm / $naturalCm, $landHeightCm / $naturalHCm))
  # Portrait when its text is large enough, otherwise whichever page gives the larger text.
  $page = "doc"; $scale = $scaleDoc
  if ($fontUnits * $scaleDoc -lt $minPt -and $scaleNgang -gt $scaleDoc) { $page = "ngang"; $scale = $scaleNgang }
  $insertCm = $naturalCm * $scale
  $textPt = $fontUnits * $scale
  $check = "ok"
  if ($textPt -lt $minPt) { $check = "SMALL: text below $minPt pt" }
  $rows += [pscustomobject]@{
    Figure = $f.BaseName
    NaturalCm = "{0:0.0} x {1:0.0}" -f $naturalCm, $naturalHCm
    Page = $page
    InsertCm = [Math]::Round($insertCm, 1)
    TextPt = [Math]::Round($textPt, 1)
    Check = $check
  }
}
$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
Write-Output "Insert each SVG with width=<InsertCm>cm in the Markdown, e.g. {#fig:name width=12.3cm}."
Write-Output "Page 'ngang': wrap the image in a landscape block, a line '::: ngang' before it and a line ':::' after it."

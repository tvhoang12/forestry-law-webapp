# Build every PlantUML figure in bao_cao/hinh/src into bao_cao/hinh/out (SVG to insert, PNG 300 dpi to preview),
# then report, for each figure, the width to use in the Markdown and the printed text size.
# Conventions: docs/figures.md. Usage:
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1            # all figures
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1 -Only c3_*  # some figures
# Needs Java 21, Graphviz, plantuml.jar (path in env PLANTUML_JAR).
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

& $java -jar $jar -charset UTF-8 -tsvg -o $out $paths
if ($LASTEXITCODE -ne 0) { throw "PlantUML failed while building SVG." }
& $java -jar $jar -charset UTF-8 -tpng "-Sdpi=300" -o $out $paths
if ($LASTEXITCODE -ne 0) { throw "PlantUML failed while building PNG." }

# Printed size: 1 PlantUML unit is inserted as 1 pt, so the 10 pt font of style.puml prints at 10 pt.
# A figure wider than the 16 cm text width is shrunk to 16 cm; its text must stay >= 8 pt.
$textWidthCm = 16.0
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
  $naturalCm = $w * 2.54 / 72.0
  $insertCm = [Math]::Min($naturalCm, $textWidthCm)
  $textPt = $fontUnits * $insertCm / $naturalCm
  $check = "ok"
  if ($textPt -lt $minPt) { $check = "TOO SMALL: split or re-layout" }
  $rows += [pscustomobject]@{
    Figure = $f.BaseName
    NaturalCm = [Math]::Round($naturalCm, 1)
    InsertCm = [Math]::Round($insertCm, 1)
    TextPt = [Math]::Round($textPt, 1)
    Check = $check
  }
}
$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Output
Write-Output "Insert each SVG with width=<InsertCm>cm in the Markdown, e.g. {#fig:name width=12.3cm}."

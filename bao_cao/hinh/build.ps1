# Export every draw.io figure in bao_cao/hinh/drawio into bao_cao/hinh/out (SVG to insert, PNG 300 dpi for Word),
# then report, for each figure, the width to use in the Markdown and the printed text size.
# The .drawio files are the source of the figures (converted once from PlantUML by chuyen_drawio.ps1; src/*.puml is kept
# for reference only). Conventions: docs/figures.md. Usage:
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1            # all figures
#   powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1 -Only c3_*  # some figures
# Needs draw.io Desktop (winget install JGraph.Draw; env DRAWIO if elsewhere) and Edge or Chrome (env BROWSER) for the PNG.
param([string]$Only = "*")
$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $here "drawio"
$out = Join-Path $here "out"

$drawio = $env:DRAWIO
if (-not $drawio) {
  $drawio = @("$env:LOCALAPPDATA\Programs\draw.io\draw.io.exe", "C:\Program Files\draw.io\draw.io.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $drawio -or -not (Test-Path $drawio)) { throw "draw.io not found. Install: winget install JGraph.Draw, or set env DRAWIO." }

New-Item -ItemType Directory -Force $out | Out-Null
$files = @(Get-ChildItem $src -Filter "$Only.drawio")
if ($files.Count -eq 0) { Write-Output "No figure to build."; exit 0 }

# PNG: the PNG export of draw.io hangs on large figures (about 50 Mpx and up at 300 dpi), so the PNG is rasterized
# from the exported SVG by headless Edge (or Chrome; env BROWSER to choose), at full size, never shrunk.
$browser = $env:BROWSER
if (-not $browser) {
  $browser = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
               "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $browser -or -not (Test-Path $browser)) { throw "Edge or Chrome not found (needed for PNG). Set env BROWSER." }
$profileDir = Join-Path $env:TEMP "build-hinh-browser"

# 1 don vi draw.io = 1 pt khi chen (giu quy uoc cua PlantUML), nen PNG 300 dpi can ti le 300/72. Vien 7 don vi.
$scale = 300 / 72
# draw.io va trinh duyet doi khi treo khong thoat: moi lan chay co han 180 s, qua han thi diet ca cay tien trinh, thu lai.
function Invoke-Timed([string]$exe, [string[]]$argv, [string]$dest) {
  for ($try = 1; $try -le 3; $try++) {
    Remove-Item $dest -ErrorAction SilentlyContinue
    $p = Start-Process $exe -ArgumentList $argv -PassThru -WindowStyle Hidden
    if ($p.WaitForExit(180000)) {
      if ($p.ExitCode -eq 0 -and (Test-Path $dest)) { return }
    } else {
      & taskkill.exe /PID $p.Id /T /F 2>$null | Out-Null
    }
    Write-Output "  retry $try failed: $(Split-Path $dest -Leaf)"
  }
  throw "Export failed: $(Split-Path $dest -Leaf)."
}

$utf8 = New-Object System.Text.UTF8Encoding $false
foreach ($f in $files) {
  $svgOut = Join-Path $out ($f.BaseName + ".svg")
  $pngOut = Join-Path $out ($f.BaseName + ".png")
  Invoke-Timed $drawio @('-x', '-f', 'svg', '-b', '7', '-o', "`"$svgOut`"", "`"$($f.FullName)`"") $svgOut
  # draw.io ghi mau dang light-dark(sang, toi): giu mau sang, de Word, pandoc va trinh xem o che do toi deu ra dung hinh.
  $t = [IO.File]::ReadAllText($svgOut)
  $t = [regex]::Replace($t, 'light-dark\(((?:[^(),]|\([^()]*\))+),\s*(?:[^(),]|\([^()]*\))+\)', '$1')
  $t = $t -replace 'color-scheme:\s*light dark;?', 'color-scheme: light;'
  [IO.File]::WriteAllText($svgOut, $t, $utf8)
  $w = [math]::Ceiling([double][regex]::Match($t, '<svg[^>]*?\swidth="([0-9.]+)px"').Groups[1].Value)
  $h = [math]::Ceiling([double][regex]::Match($t, '<svg[^>]*?\sheight="([0-9.]+)px"').Groups[1].Value)
  if ($w -le 0 -or $h -le 0) { throw "No width/height in $svgOut." }
  Invoke-Timed $browser @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', "--user-data-dir=`"$profileDir`"",
    "--force-device-scale-factor=$scale", "--window-size=$w,$h", "--screenshot=`"$pngOut`"", ([Uri]$svgOut).AbsoluteUri) $pngOut
}

# Printed size: 1 draw.io unit is inserted as 1 pt, so a 10 pt label prints at 10 pt.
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
  $m = [regex]::Match($head, 'viewBox="[-0-9.]+ [-0-9.]+ ([0-9.]+) ([0-9.]+)"')
  if (-not $m.Success) { $rows += [pscustomobject]@{ Figure = $f.BaseName; NaturalCm = "?"; InsertCm = "?"; TextPt = "?"; Check = "no viewBox" }; continue }
  $w = [double]$m.Groups[1].Value
  $h = [double]$m.Groups[2].Value
  $naturalCm = $w * 2.54 / 72.0
  $naturalHCm = $h * 2.54 / 72.0
  # Font size actually used in the figure (most frequent fontSize of the .drawio); the Visual Paradigm theme gave 13-14.
  $model = Get-Content $f.FullName -Raw -Encoding UTF8
  $sizes = [regex]::Matches($model, 'fontSize=([0-9.]+)') | ForEach-Object { [double]$_.Groups[1].Value }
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

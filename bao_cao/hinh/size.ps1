Get-ChildItem "$PSScriptRoot\out" -Filter c3_*.svg | ForEach-Object {
  $m=[regex]::Match((Get-Content $_.FullName -Raw -Encoding UTF8),'viewBox="0 0 ([0-9.]+) ([0-9.]+)"')
  "{0,-28} {1,5:N1} x {2,5:N1} cm" -f $_.BaseName, ([double]$m.Groups[1].Value*2.54/72), ([double]$m.Groups[2].Value*2.54/72)
}

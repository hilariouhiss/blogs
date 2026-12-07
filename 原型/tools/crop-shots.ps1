# Cuts a full-page screenshot (shots/<Name>.png) into screen-high slices (shots/<OutDir>/<Name>-NN.jpg)
# so each screen can be looked at on its own. The kit's shoot.mjs writes section tiles only at 1440 and
# at a phone width; this covers the widths between.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\crop-shots.ps1 -Name index-1024 -Slice 768 -OutDir slices-1024
param([Parameter(Mandatory = $true)][string]$Name, [Parameter(Mandatory = $true)][int]$Slice, [Parameter(Mandatory = $true)][string]$OutDir)
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$outDirFull = Join-Path $root "shots\$OutDir"
New-Item -ItemType Directory -Force -Path $outDirFull | Out-Null
$img = [System.Drawing.Image]::FromFile((Join-Path $root "shots\$Name.png"))
$n = [math]::Ceiling($img.Height / $Slice)
for ($i = 0; $i -lt $n; $i++) {
  $h = [math]::Min($Slice, $img.Height - $i * $Slice)
  $bmp = New-Object System.Drawing.Bitmap($img.Width, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $src = New-Object System.Drawing.Rectangle(0, ($i * $Slice), $img.Width, $h)
  $dst = New-Object System.Drawing.Rectangle(0, 0, $img.Width, $h)
  $g.DrawImage($img, $dst, $src, [System.Drawing.GraphicsUnit]::Pixel)
  $out = Join-Path $outDirFull ("{0}-{1:D2}.jpg" -f $Name, ($i + 1))
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Jpeg)
  $g.Dispose(); $bmp.Dispose()
}
$img.Dispose()
"$Name : $n slices of $Slice into shots/$OutDir"

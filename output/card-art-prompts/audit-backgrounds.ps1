Add-Type -AssemblyName System.Drawing
$cards = Get-Content 'output/card-art-prompts/cards-current.json' -Raw -Encoding UTF8 | ConvertFrom-Json
$tiers = @('N','R','SR','SSR')
$rows = @()
$cache = @{}
foreach ($card in $cards) {
  for ($i=0; $i -lt 4; $i++) {
    $direct = if ($card.tiers -and $i -lt $card.tiers.Count) { $card.tiers[$i] } else { $null }
    $path = $direct
    if (-not $path -and $card.tiers) {
      for ($j=$i; $j -ge 0; $j--) { if ($card.tiers[$j]) { $path=$card.tiers[$j]; break } }
      if (-not $path) { foreach ($p in $card.tiers) { if ($p) { $path=$p; break } } }
    }
    if (-not $path) { $path=$card.art }
    $reason = @()
    if (-not $direct) { $reason += '缺少獨立階段立繪（沿用其他階段或共用圖）' }
    if (-not $path -or -not (Test-Path -LiteralPath $path)) { $reason += '圖片檔案不存在' }
    elseif (-not $cache.ContainsKey($path)) {
      $bitmap = [Drawing.Bitmap]::new((Resolve-Path -LiteralPath $path).Path)
      $alpha=0; $white=0; $edges=0; $samples=0
      for ($y=0; $y -lt 30; $y++) {
        for ($x=0; $x -lt 20; $x++) {
          $pixel=$bitmap.GetPixel([int](($x+.5)*$bitmap.Width/20),[int](($y+.5)*$bitmap.Height/30))
          $samples++
          if ($pixel.A -lt 245) { $alpha++ }
          if ($x -lt 2 -or $x -gt 17 -or $y -lt 2 -or $y -gt 27) {
            $edges++
            # Include warm off-white backdrops as well as pure white.
            $channels=@($pixel.R,$pixel.G,$pixel.B)
            $range=($channels | Measure-Object -Maximum).Maximum-($channels | Measure-Object -Minimum).Minimum
            if ($pixel.A -ge 245 -and $pixel.R -ge 230 -and $pixel.G -ge 230 -and $pixel.B -ge 230 -and $range -le 30) { $white++ }
          }
        }
      }
      $cache[$path]=@{transparent=($alpha/$samples -gt .01);white=($white/$edges -gt .6);alphaRatio=[math]::Round($alpha/$samples,3);whiteEdgeRatio=[math]::Round($white/$edges,3)}
      $bitmap.Dispose()
    }
    if ($path -and $cache.ContainsKey($path)) {
      if ($cache[$path].transparent) { $reason += '透明背景或含明顯透明區域' }
      if ($cache[$path].white) { $reason += '疑似白底（邊緣像素篩選，需目視確認）' }
    }
    $rows += [pscustomobject]@{id=$card.id;name=$card.zh;tier=$tiers[$i];direct=$direct;reference=$path;reasons=@($reason);priority=($reason.Count -gt 0);background=$cache[$path]}
  }
}
$rows | ConvertTo-Json -Depth 7 | Set-Content 'output/card-art-prompts/background-audit.json' -Encoding UTF8
# Contact sheets show current reference art only, with a dark backing to expose alpha.
$font=[Drawing.Font]::new('Arial',11)
$brush=[Drawing.Brushes]::White
for ($page=0; $page -lt [math]::Ceiling($cards.Count/24); $page++) {
  $canvas=[Drawing.Bitmap]::new(1200,800); $g=[Drawing.Graphics]::FromImage($canvas); $g.Clear([Drawing.Color]::FromArgb(35,33,47))
  $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  for ($k=0; $k -lt 24; $k++) {
    $index=$page*24+$k; if ($index -ge $cards.Count) { break }
    $c=$cards[$index]; $r=$rows | Where-Object { $_.id -eq $c.id -and $_.tier -eq 'N' } | Select-Object -First 1
    if (-not $r.reference -or -not (Test-Path -LiteralPath $r.reference)) { continue }
    $im=[Drawing.Image]::FromFile((Resolve-Path -LiteralPath $r.reference).Path)
    $x=($k%8)*150; $y=[math]::Floor($k/8)*266; $scale=[math]::Min(144/$im.Width,240/$im.Height)
    $w=[int]($im.Width*$scale); $h=[int]($im.Height*$scale)
    $g.DrawImage($im,[int]($x+(150-$w)/2),[int]$y,$w,$h)
    $g.DrawString(('#'+$c.id+' '+$c.en),$font,$brush,[single]$x,[single]($y+242))
    $im.Dispose()
  }
  $canvas.Save((Join-Path (Get-Location) ('output/card-art-prompts/references-'+$page+'.jpg')),[Drawing.Imaging.ImageFormat]::Jpeg)
  $g.Dispose(); $canvas.Dispose()
}
$font.Dispose()
Write-Output ('Stages: '+$rows.Count+'; priority: '+@($rows | Where-Object priority).Count)

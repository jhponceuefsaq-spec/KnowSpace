# KnowSpace Local Server + Real Spanish MP3 TTS Engine
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8765
$prefix = "http://localhost:$port/"

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
try {
  $listener.Start()
} catch {
  Write-Host "No se pudo iniciar en $prefix (quizá ya está abierto): $_" -ForegroundColor Yellow
  exit 1
}

Write-Output "KnowSpace Server activo en $prefix (con motor TTS MP3)"

$mime = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".webmanifest" = "application/manifest+json; charset=utf-8"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".webp" = "image/webp"
  ".svg"  = "image/svg+xml"
  ".mp3"  = "audio/mpeg"
  ".wav"  = "audio/wav"
}

$ttsCache = @{}

function Split-TtsChunks([string]$text, [int]$maxLen = 175) {
  $clean = ($text -replace "[\r\n\t]+", " " -replace "\s+", " ").Trim()
  if (-not $clean) { return @() }
  $sentences = [regex]::Split($clean, "(?<=[\.\!\?\;\:])\s+")
  $chunks = New-Object System.Collections.Generic.List[string]
  $current = ""

  foreach ($s in $sentences) {
    $seg = $s.Trim()
    if (-not $seg) { continue }
    if ($seg.Length -le $maxLen) {
      if ($current -and ($current.Length + 1 + $seg.Length -le $maxLen)) {
        $current = "$current $seg"
      } else {
        if ($current) { $chunks.Add($current) }
        $current = $seg
      }
    } else {
      if ($current) { $chunks.Add($current); $current = "" }
      $words = $seg -split "\s+"
      $buf = ""
      foreach ($w in $words) {
        if ($buf -and ($buf.Length + 1 + $w.Length -le $maxLen)) {
          $buf = "$buf $w"
        } elseif ($w.Length -gt $maxLen) {
          if ($buf) { $chunks.Add($buf); $buf = "" }
          $chunks.Add($w.Substring(0, $maxLen))
        } else {
          if ($buf) { $chunks.Add($buf) }
          $buf = $w
        }
      }
      if ($buf) { $chunks.Add($buf) }
    }
  }
  if ($current) { $chunks.Add($current) }
  return $chunks
}

function Synthesize-Mp3([string]$text, [string]$lang = "es-ES") {
  $allowedLangs = @("es", "es-ES", "es-MX", "es-US", "es-419", "en")
  if ($allowedLangs -notcontains $lang) { $lang = "es" }
  $cacheKey = "$lang|$text"
  if ($ttsCache.ContainsKey($cacheKey)) {
    return $ttsCache[$cacheKey]
  }

  $chunks = Split-TtsChunks -text $text -maxLen 175
  $ms = New-Object System.IO.MemoryStream
  $wc = New-Object System.Net.WebClient
  $wc.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")

  try {
    foreach ($chunk in $chunks) {
      $q = [Uri]::EscapeDataString($chunk)
      $url = "https://translate.google.com/translate_tts?ie=UTF-8&tl=$lang&client=tw-ob&q=$q"
      $chunkBytes = $wc.DownloadData($url)
      if ($chunkBytes -and $chunkBytes.Length -gt 0) {
        $ms.Write($chunkBytes, 0, $chunkBytes.Length)
      }
    }
  } finally {
    $wc.Dispose()
  }

  $allBytes = $ms.ToArray()
  $ms.Dispose()
  if ($allBytes.Length -gt 0 -and $ttsCache.Count -lt 80) {
    $ttsCache[$cacheKey] = $allBytes
  }
  return $allBytes
}

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response
    $res.Headers.Add("Access-Control-Allow-Origin", "*")
    $res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $res.Headers.Add("Access-Control-Allow-Headers", "Content-Type")

    if ($req.HttpMethod -eq "OPTIONS") {
      $res.StatusCode = 204
      $res.OutputStream.Close()
      continue
    }

    $absPath = $req.Url.AbsolutePath

    # Endpoint: /api/health
    if ($absPath -eq "/api/health") {
      $payload = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true,"tts":true}')
      $res.ContentType = "application/json; charset=utf-8"
      $res.ContentLength64 = $payload.Length
      $res.OutputStream.Write($payload, 0, $payload.Length)
      $res.OutputStream.Close()
      continue
    }

    # Endpoint: /api/tts (GET or POST -> real audio/mpeg stream)
    if ($absPath -eq "/api/tts") {
      $ttsText = ""
      $ttsLang = "es-ES"

      if ($req.HttpMethod -eq "POST") {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $rawBody = $reader.ReadToEnd()
        $reader.Dispose()
        if ($rawBody) {
          $parsed = $rawBody | ConvertFrom-Json
          $ttsText = [string]$parsed.text
          if ($parsed.lang) { $ttsLang = [string]$parsed.lang }
        }
      } else {
        $ttsText = [string]$req.QueryString["text"]
        if ($req.QueryString["lang"]) { $ttsLang = [string]$req.QueryString["lang"] }
      }

      if (-not $ttsText -or -not $ttsText.Trim()) {
        $res.StatusCode = 400
        $res.OutputStream.Close()
        continue
      }

      try {
        $audioBytes = Synthesize-Mp3 -text $ttsText -lang $ttsLang
        $res.ContentType = "audio/mpeg"
        $res.Headers.Add("Cache-Control", "no-store")
        $res.ContentLength64 = $audioBytes.Length
        $res.OutputStream.Write($audioBytes, 0, $audioBytes.Length)
      } catch {
        $errMsg = [System.Text.Encoding]::UTF8.GetBytes("{`"error`":`"TTS fallo: $($_.Exception.Message -replace '"','')`"}")
        $res.StatusCode = 502
        $res.ContentType = "application/json; charset=utf-8"
        $res.ContentLength64 = $errMsg.Length
        $res.OutputStream.Write($errMsg, 0, $errMsg.Length)
      }
      $res.OutputStream.Close()
      continue
    }

    # Static files
    $rel = $absPath.TrimStart('/')
    if (-not $rel) { $rel = "index.html" }
    $rel = $rel -replace '\.\.', ''
    $path = Join-Path $root $rel
    if (Test-Path $path -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($path).ToLower()
      $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { "application/octet-stream" }
      $res.Headers.Add("Cache-Control", "no-store")
      $bytes = [System.IO.File]::ReadAllBytes($path)
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
    }
    $res.OutputStream.Close()
  } catch {
    # Ignore aborted client connections gracefully
  }
}

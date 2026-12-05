<#
.SYNOPSIS
  Обновляет распакованное расширение PrintOS Помощник из GitHub Releases.

.DESCRIPTION
  Скачивает plugin-dist.zip из последнего релиза, проверяет HTTP-статус,
  распаковывает архив во временную папку и только после проверки manifest.json
  заменяет целевую папку расширения. Права администратора не требуются.

.EXAMPLE
  .\update-unpacked.ps1 -Repo "owner/repo" -Target "$env:LOCALAPPDATA\PrintOSHelper\extension"

.EXAMPLE
  $env:PRINTOS_GITHUB_REPO = "owner/repo"; .\update-unpacked.ps1
#>
[CmdletBinding()]
param(
  [string]$Repo = $env:PRINTOS_GITHUB_REPO,
  [string]$Target = $env:PRINTOS_EXTENSION_DIR,
  [string]$AssetName = 'plugin-dist.zip'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Find-ExtensionRoot {
  param([Parameter(Mandatory = $true)][string]$Path)

  if (Test-Path -LiteralPath (Join-Path $Path 'manifest.json') -PathType Leaf) {
    return $Path
  }

  $manifest = Get-ChildItem -LiteralPath $Path -Filter 'manifest.json' `
    -Recurse -File -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $manifest) {
    throw 'В скачанном архиве не найден manifest.json.'
  }
  return $manifest.DirectoryName
}

if ([string]::IsNullOrWhiteSpace($Repo)) { $Repo = 'Tro48/printos-knives-calculator' }
$Repo = $Repo.Trim().Trim('/')
if ($Repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
  throw 'Укажите репозиторий в формате owner/repo через -Repo или PRINTOS_GITHUB_REPO.'
}

if ([string]::IsNullOrWhiteSpace($Target)) {
  $Target = Join-Path $env:LOCALAPPDATA 'PrintOSHelper\extension'
}
$Target = [System.IO.Path]::GetFullPath($Target)

$url = "https://github.com/$Repo/releases/latest/download/$AssetName"
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) `
  ('printos-update-' + [guid]::NewGuid().ToString('N'))
$zipPath = Join-Path $tempRoot $AssetName
$extractPath = Join-Path $tempRoot 'extract'
$backupPath = Join-Path $tempRoot 'previous'

try {
  New-Item -ItemType Directory -Force -Path $tempRoot | Out-Null

  Add-Type -AssemblyName System.Net.Http
  $client = [System.Net.Http.HttpClient]::new()
  try {
    $response = $client.GetAsync($url).GetAwaiter().GetResult()
    try {
      if (-not $response.IsSuccessStatusCode) {
        throw "Не удалось скачать ${AssetName}: HTTP $([int]$response.StatusCode) $($response.ReasonPhrase)."
      }
      $stream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
      try {
        $file = [System.IO.File]::Create($zipPath)
        try {
          $stream.CopyTo($file)
        } finally {
          $file.Dispose()
        }
      } finally {
        $stream.Dispose()
      }
    } finally {
      $response.Dispose()
    }
  } finally {
    $client.Dispose()
  }

  Expand-Archive -LiteralPath $zipPath -DestinationPath $extractPath -Force
  $source = Find-ExtensionRoot -Path $extractPath

  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Target) | Out-Null
  if (Test-Path -LiteralPath $Target) {
    Move-Item -LiteralPath $Target -Destination $backupPath -Force
  }

  New-Item -ItemType Directory -Force -Path $Target | Out-Null
  try {
    Copy-Item -Path (Join-Path $source '*') -Destination $Target -Recurse -Force
  } catch {
    Remove-Item -LiteralPath $Target -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $backupPath) {
      Move-Item -LiteralPath $backupPath -Destination $Target -Force
    }
    throw
  }

  Write-Host "Расширение обновлено: $Target"
} finally {
  if (Test-Path -LiteralPath $tempRoot) {
    Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}

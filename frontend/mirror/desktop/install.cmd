@echo off
rem ATOMS Mirror desktop module for Windows. Adds one folder and one registry value to your account:
rem   %LOCALAPPDATA%\ATOMS Mirror
rem   HKCU\Software\Google\Chrome\NativeMessagingHosts\vn.atoms.mirror
rem No administrator rights, background service or start-up item. To remove it, run with: remove
chcp 65001 >nul
set "MIRROR_FILE=%~f0"
set "MIRROR_ACTION=%~1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:MIRROR_FILE); Invoke-Expression $t.Substring($t.LastIndexOf('#INSTALL'+'#')+9)"
set "MIRROR_RESULT=%ERRORLEVEL%"
if not defined MIRROR_QUIET pause
exit /b %MIRROR_RESULT%
#INSTALL#
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$folder = Join-Path $env:LOCALAPPDATA 'ATOMS Mirror'
$key = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\vn.atoms.mirror'
try {
  if ($env:MIRROR_ACTION -eq 'remove') {
    foreach ($name in 'host.ps1', 'host.cmd', 'vn.atoms.mirror.json') {
      Remove-Item (Join-Path $folder $name) -ErrorAction SilentlyContinue
    }
    if ((Test-Path $folder) -and -not (Get-ChildItem $folder)) { Remove-Item $folder }
    Remove-Item $key -ErrorAction SilentlyContinue
    Write-Host 'ATOMS Mirror: removed / đã gỡ.'
    exit 0
  }
  [void](New-Item -ItemType Directory -Force $folder)
  $utf8 = New-Object Text.UTF8Encoding $false
  $module = @'
__HOST__
'@
  $module = $module.Replace("'`#@", "'@")
  [IO.File]::WriteAllText((Join-Path $folder 'host.ps1'), $module, $utf8)
  [IO.File]::WriteAllText((Join-Path $folder 'host.cmd'),
    "@powershell -NoProfile -ExecutionPolicy Bypass -File `"%~dp0host.ps1`"`r`n", $utf8)
  $manifest = Join-Path $folder 'vn.atoms.mirror.json'
  # A path beside the manifest is resolved by Chrome, so the user name never needs escaping.
  [IO.File]::WriteAllText($manifest,
    '{"name":"vn.atoms.mirror","description":"ATOMS Mirror","path":"host.cmd","type":"stdio","allowed_origins":["chrome-extension://__ID__/"]}', $utf8)
  [void](New-Item -Force $key)
  Set-Item $key $manifest
  $ready = & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $folder 'host.ps1') -Check
  if ("$ready".Trim() -ne 'ready') { throw 'The module did not start.' }
  Write-Host "`nATOMS Mirror: ready. Return to the ATOMS page in Chrome."
  Write-Host "Đã cài xong. Quay lại trang ATOMS trong Chrome.`n"
  exit 0
} catch {
  Write-Host "`nATOMS Mirror: $($_.Exception.Message)"
  Write-Host "Chưa cài được. Máy công ty có thể chặn PowerShell, hãy hỏi bộ phận IT.`n"
  exit 1
}

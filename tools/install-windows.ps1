#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$package = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
if (-not $package -or $package.SignatureKind -ne 'Store') {
  throw 'Không tìm thấy bản Codex Microsoft Store. Hãy cài bản Codex Store trước.'
}
$exe = Join-Path $package.InstallLocation 'app\ChatGPT.exe'
$node = Join-Path $package.InstallLocation 'app\resources\cua_node\bin\node.exe'
if (-not (Test-Path -LiteralPath $exe)) { throw 'Không tìm thấy ChatGPT.exe trong gói Codex Store.' }
if (-not (Test-Path -LiteralPath $node)) { throw 'Bản Codex này không có Node runtime tích hợp cần thiết.' }
$launcher = Join-Path $root 'tools\launch.ps1'
$hiddenLauncher = Join-Path $root 'tools\launch-hidden.vbs'
if (-not (Test-Path -LiteralPath $launcher)) { throw 'Thiếu tools\launch.ps1.' }
if (-not (Test-Path -LiteralPath $hiddenLauncher)) { throw 'Thiếu tools\launch-hidden.vbs.' }
$version = (& $node --version).Trim()
if ($version -notmatch '^v(2[2-9]|[3-9]\d)\.') { throw "Node runtime $version chưa đáp ứng yêu cầu Node 22+." }
foreach ($script in @('src\bridge.mjs','src\cdp-client.mjs','src\protocol.mjs','src\page-selector.mjs','src\launch-session.mjs','client\injected.js')) {
  & $node --check (Join-Path $root $script)
  if ($LASTEXITCODE -ne 0) { throw "Cú pháp JavaScript không hợp lệ: $script" }
}

$desktop = [Environment]::GetFolderPath('Desktop')
$stateRoot = Join-Path $env:LOCALAPPDATA 'CodexPerlicaNova'
$backupRoot = Join-Path $stateRoot 'shortcut-backup'
New-Item -ItemType Directory -Path $desktop -Force | Out-Null
New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
$shell = New-Object -ComObject WScript.Shell
$powerShellExe = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$wscriptExe = Join-Path $env:WINDIR 'System32\wscript.exe'
$arguments = '"' + $hiddenLauncher + '"'

# Stop an old quiet companion from earlier Nova installations so only the
# unified Codex launcher remains active after this upgrade.
try {
  $oldResidents = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction Stop | Where-Object {
    $_.CommandLine -match '(?i)Codex[- ]Perlica[- ]Nova.*resident\.ps1'
  }
  foreach ($process in $oldResidents) {
    try {
      Stop-Process -Id ([int]$process.ProcessId) -Force -ErrorAction Stop
      Write-Host "Đã tắt helper Nova cũ (PID $($process.ProcessId))." -ForegroundColor Cyan
    } catch {
      Write-Warning "Không thể tắt helper Nova cũ (PID $($process.ProcessId)): $($_.Exception.Message)"
    }
  }
} catch {
  Write-Warning 'Không kiểm tra được tiến trình helper cũ. Nếu icon Nova cũ còn ở khay hệ thống, hãy thoát nó thủ công.'
}

# Preserve an unrelated pre-existing Desktop shortcut outside the visible Desktop.
$shortcutPath = Join-Path $desktop 'Codex.lnk'
if (Test-Path -LiteralPath $shortcutPath) {
  $existing = $shell.CreateShortcut($shortcutPath)
  $isCurrentLauncher = ($existing.TargetPath -ieq $wscriptExe) -and ($existing.Arguments -like ('*' + $hiddenLauncher + '*'))
  if (-not $isCurrentLauncher) {
    $backupPath = Join-Path $backupRoot 'Codex-original.lnk'
    if (-not (Test-Path -LiteralPath $backupPath)) {
      Copy-Item -LiteralPath $shortcutPath -Destination $backupPath
      Write-Host "Đã sao lưu shortcut Codex cũ vào: $backupPath" -ForegroundColor Yellow
    }
  }
}

# Remove only the old Nova shortcuts created by this installation. The signed
# Microsoft Store app registration and its original Start Menu entry are untouched.
$legacyShortcuts = @(
  (Join-Path $desktop 'Codex Perlica Nova.lnk'),
  (Join-Path $desktop 'Codex (Perlica Nova).lnk'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex Perlica Nova.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex (Perlica Nova).lnk')
)
foreach ($legacyPath in $legacyShortcuts) {
  if (-not (Test-Path -LiteralPath $legacyPath)) { continue }
  try {
    $legacy = $shell.CreateShortcut($legacyPath)
    $target = [string]$legacy.TargetPath
    $shortcutArguments = [string]$legacy.Arguments
    $knownOldScript = $shortcutArguments.Contains((Join-Path $root 'tools\resident.ps1')) -or
      $shortcutArguments.Contains((Join-Path $root 'tools\launch.ps1'))
    $recognizedNovaPath = $shortcutArguments -match '(?i)Codex[- ]Perlica[- ]Nova.*\\tools\\(resident|launch)\.ps1'
    $isOldNovaShortcut = ($target -ieq $powerShellExe) -and ($knownOldScript -or $recognizedNovaPath)
    if ($isOldNovaShortcut) {
      Remove-Item -LiteralPath $legacyPath -Force
      Write-Host "Đã gộp và loại bỏ shortcut phụ cũ: $legacyPath" -ForegroundColor Cyan
    }
  } catch {
    Write-Warning "Không thể kiểm tra shortcut cũ: $legacyPath. Bỏ qua để tránh xóa nhầm."
  }
}

# One visible entry point: click Codex to run Nova's bridge, intro video,
# Welcome Voice, and then the Codex interface. There is no separate tray app.
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $wscriptExe
$shortcut.Arguments = $arguments
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = "$exe,0"
$shortcut.Description = 'Codex with optional local appearance and welcome settings.'
$shortcut.Save()

Write-Host ''
Write-Host 'Đã gộp thành một lối mở duy nhất: Codex.' -ForegroundColor Green
Write-Host 'Bấm shortcut Codex trên Desktop để mở Codex. Màn hình chờ và lời chào mặc định đang tắt.' -ForegroundColor Cyan
Write-Host 'Không cần chạy Nova riêng ở khay hệ thống nữa.' -ForegroundColor Green
Write-Host 'Muốn bật lại màn hình chờ, vào Codex và nhấn Ctrl + Alt + Z.' -ForegroundColor Cyan
Write-Host 'Nếu đã ghim shortcut Codex/Nova cũ vào taskbar, hãy bỏ ghim và ghim lại shortcut Codex mới trên Desktop.' -ForegroundColor Yellow
Write-Host 'Biểu tượng Codex gốc trong Start Menu/Microsoft Store vẫn được giữ nguyên; mở trực tiếp biểu tượng gốc sẽ bỏ qua Nova.' -ForegroundColor Yellow

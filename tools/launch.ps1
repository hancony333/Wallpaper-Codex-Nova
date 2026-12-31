#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$package = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
if (-not $package -or $package.SignatureKind -ne 'Store') { throw 'Không tìm thấy bản Codex Microsoft Store.' }
$exe = Join-Path $package.InstallLocation 'app\ChatGPT.exe'
$node = Join-Path $package.InstallLocation 'app\resources\cua_node\bin\node.exe'
if (-not (Test-Path $exe) -or -not (Test-Path $node)) { throw 'Thiếu ChatGPT.exe hoặc Node runtime trong gói Codex.' }
$busy = Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $exe }
if ($busy) { throw 'Codex đang chạy. Hãy thoát hoàn toàn Codex rồi chạy lại shortcut.' }
$port = 19352
$listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
if ($listener) { throw "Cổng cục bộ $port đang được sử dụng. Để an toàn, Nova không tự kết nối vào tiến trình không xác định." }
$launchSession = [guid]::NewGuid().ToString('N')
$state = Join-Path $env:LOCALAPPDATA 'CodexPerlicaNova'
New-Item -ItemType Directory -Path $state -Force | Out-Null
$log = Join-Path $state 'launch.log'
try {
  $app = Start-Process -FilePath $exe -ArgumentList @('--remote-debugging-address=127.0.0.1', "--remote-debugging-port=$port", '--autoplay-policy=no-user-gesture-required') -PassThru
  $packageRoot = [IO.Path]::GetFullPath($package.InstallLocation).TrimEnd('\') + '\'
  $deadline = (Get-Date).AddSeconds(30)
  $verified = $false
  $ownerPid = 0
  while ((Get-Date) -lt $deadline) {
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
    if ($listeners.Count -gt 0) {
      foreach ($item in $listeners) {
        if ($item.LocalAddress -ne '127.0.0.1') { throw 'DevTools khong chi lang nghe tren loopback.' }
        $owner = Get-Process -Id $item.OwningProcess -ErrorAction Stop
        $ownerPath = [IO.Path]::GetFullPath($owner.Path)
        if (-not $ownerPath.StartsWith($packageRoot, [StringComparison]::OrdinalIgnoreCase)) {
          throw 'Cong debug khong thuoc tien trinh trong goi Codex Store.'
        }
      }
      $ownerPid = [int]$listeners[0].OwningProcess
      $verified = $true
      break
    }
    Start-Sleep -Milliseconds 100
  }
  if (-not $verified) { throw 'Codex khong mo cong debug cuc bo trong 30 giay.' }
  $bridgeScript = '"' + (Join-Path $root 'src\bridge.mjs') + '"'
  $bridge = Start-Process -FilePath $node -ArgumentList @($bridgeScript, "$port", "$ownerPid", $launchSession) -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $state 'bridge-error.log')
  [pscustomobject]@{ time = (Get-Date).ToString('o'); status = 'started'; appPid = $app.Id; debugOwnerPid = $ownerPid; bridgePid = $bridge.Id; port = $port; launchSession = $launchSession } | ConvertTo-Json | Set-Content -LiteralPath $log -Encoding UTF8
} catch {
  [pscustomobject]@{ time = (Get-Date).ToString('o'); status = 'failed'; error = $_.Exception.Message } | ConvertTo-Json | Set-Content -LiteralPath $log -Encoding UTF8
  throw
}

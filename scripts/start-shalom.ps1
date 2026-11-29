$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$PowerPointBridge = Join-Path $Root "scripts\PowerPoint-Bridge\bridge.ps1"
$GrandMAFolder = Join-Path $Root "tools\grandma2-bridge"
$Log = Join-Path $env:TEMP "Shalom-Inicializador.log"
"[$(Get-Date -Format s)] Inicializando Shalom" | Set-Content -Path $Log -Encoding UTF8

function Test-LocalService([int]$Port, [string]$Path) {
  try {
    $r = Invoke-WebRequest -Uri ("http://127.0.0.1:{0}{1}" -f $Port, $Path) -TimeoutSec 2 -UseBasicParsing
    return ($r.StatusCode -eq 200)
  } catch { return $false }
}

if (-not (Test-LocalService 17843 "/health")) {
  if (Test-Path $PowerPointBridge) {
    $args = '-NoProfile -ExecutionPolicy Bypass -File "' + $PowerPointBridge + '"'
    Start-Process -FilePath "powershell.exe" -WindowStyle Minimized -ArgumentList $args
    Start-Sleep -Seconds 2
    if (Test-LocalService 17843 "/health") { "Ponte PowerPoint iniciada." | Add-Content $Log }
    else { "Ponte PowerPoint iniciada, mas ainda nao confirmou resposta." | Add-Content $Log }
  } else { "Arquivo bridge.ps1 nao encontrado: $PowerPointBridge" | Add-Content $Log }
} else { "Ponte PowerPoint ja estava ativa." | Add-Content $Log }

if (-not (Test-LocalService 17842 "/status")) {
  $node = Get-Command node -ErrorAction SilentlyContinue
  $startBat = Join-Path $GrandMAFolder "start-windows.bat"
  if ($node -and (Test-Path $startBat)) {
    $args = '/c "' + $startBat + '"'
    Start-Process -FilePath "cmd.exe" -WorkingDirectory $GrandMAFolder -WindowStyle Minimized -ArgumentList $args
    Start-Sleep -Seconds 2
    if (Test-LocalService 17842 "/status") { "Ponte GrandMA2 iniciada." | Add-Content $Log }
    else { "Ponte GrandMA2 iniciada, mas ainda nao confirmou resposta." | Add-Content $Log }
  } else { "Ponte GrandMA2 nao iniciada: Node.js ou start-windows.bat ausente." | Add-Content $Log }
} else { "Ponte GrandMA2 ja estava ativa." | Add-Content $Log }

$started = $false
$app = Get-StartApps | Where-Object { $_.Name -match "SPresenter" } | Select-Object -First 1
if ($app -and $app.AppID) {
  try {
    Start-Process -FilePath "explorer.exe" -ArgumentList ("shell:AppsFolder\" + $app.AppID)
    $started = $true
    "SPresenter aberto pelo menu Iniciar." | Add-Content $Log
  } catch {}
}
if (-not $started) {
  $shortcutRoots = @(
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
    "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
    "$env:USERPROFILE\Desktop",
    "$env:PUBLIC\Desktop"
  )
  $shortcut = Get-ChildItem -Path $shortcutRoots -Filter "*.lnk" -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.BaseName -match "SPresenter" } | Select-Object -First 1
  if ($shortcut) {
    Start-Process -FilePath $shortcut.FullName
    $started = $true
    "SPresenter aberto pelo atalho $($shortcut.FullName)." | Add-Content $Log
  }
}
if (-not $started) {
  "SPresenter nao foi localizado automaticamente." | Add-Content $Log
  Start-Process explorer.exe -ArgumentList ('"' + $Root + '"')
  Write-Host ""
  Write-Host "Nao encontrei o SPresenter no menu Iniciar nem nos atalhos." -ForegroundColor Yellow
  Write-Host "Abra o SPresenter manualmente. As pontes auxiliares foram verificadas."
} else {
  Write-Host "Inicializacao Shalom concluida. Confira as janelas minimizadas das pontes." -ForegroundColor Green
}
Write-Host "Log: $Log"
Start-Sleep -Seconds 3

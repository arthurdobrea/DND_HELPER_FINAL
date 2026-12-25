@echo off
rem DnD: builds and starts the server (DnD Helper) and the client (DnD Tracker) on this PC. Same file in both repos.
rem The script itself is below the marker line, in PowerShell.
title DnD: server + client
set "DND_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t = [IO.File]::ReadAllText($env:DND_SELF); Invoke-Expression $t.Substring($t.IndexOf('#'+'PS#'))"
set "DND_CODE=%ERRORLEVEL%"
echo.
pause
exit /b %DND_CODE%
#PS#
# ---------- Настройки. Пусто — найти самому ----------
$ServerDir = ''   # папка сервера, например D:\DndProject
$ClientDir = ''   # папка клиента, например C:\Users\Admin\IdeaProjects\dnd-tracker

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Step($t) { Write-Host "`n=== $t" -ForegroundColor Cyan }
function Warn($t) { Write-Host "ВНИМАНИЕ: $t" -ForegroundColor Yellow }
function Fail($t) { Write-Host "ОШИБКА: $t" -ForegroundColor Red; exit 1 }
function First($list) { $list | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1 }
function IsServer($d) { $d -and (Test-Path "$d\docker-compose.yml") -and (Test-Path "$d\src\app\api\sync") }
function IsClient($d) { $d -and (Test-Path "$d\gradlew.bat") -and (Test-Path "$d\webApp") -and (Test-Path "$d\androidApp") }

# ---------- Где лежат проекты ----------
$here = Split-Path $env:DND_SELF
$near = Split-Path $here
if (-not $ServerDir) {
    $ServerDir = @($here, "$near\DndProject", "$near\DND_HELPER_FINAL", 'D:\DndProject', 'D:\DND_HELPER_FINAL', "$HOME\IdeaProjects\DND_HELPER_FINAL") | Where-Object { IsServer $_ } | Select-Object -First 1
}
if (-not $ClientDir) {
    $ClientDir = @($here, "$near\dnd-tracker", "$HOME\IdeaProjects\dnd-tracker", 'D:\dnd-tracker') | Where-Object { IsClient $_ } | Select-Object -First 1
}
if (-not (IsServer $ServerDir)) { Fail 'не нашёл папку сервера. Впишите её в $ServerDir в начале этого файла.' }
if (-not (IsClient $ClientDir)) { Fail 'не нашёл папку клиента. Впишите её в $ClientDir в начале этого файла.' }
Write-Host "Сервер: $ServerDir"
Write-Host "Клиент: $ClientDir"

# Ключ входа: ACCESS_KEY из .env сервера, иначе стандартный из docker-compose.yml.
$key = ''
if (Test-Path "$ServerDir\.env") {
    $line = Get-Content "$ServerDir\.env" -Encoding UTF8 | Where-Object { $_ -match '^\s*ACCESS_KEY\s*=' } | Select-Object -Last 1
    if ($line) { $key = ($line -replace '^\s*ACCESS_KEY\s*=', '').Trim().Trim('"', "'") }
}
if (-not $key) { $key = 'changeme' }
$keyUrl = [uri]::EscapeDataString($key)

# ---------- Docker ----------
Step 'Docker'
# docker.exe может лежать в профиле пользователя и не быть в PATH: ищем сами и ставим его папку первой.
$docker = First @("$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin\docker.exe", "$env:ProgramFiles\Docker\Docker\resources\bin\docker.exe", (Get-Command docker.exe -ErrorAction SilentlyContinue).Source)
if (-not $docker) { Fail 'Docker не установлен: https://www.docker.com/products/docker-desktop' }
$env:PATH = "$(Split-Path $docker);$env:PATH"
function DockerUp {
    $ErrorActionPreference = 'Continue'
    $script:dockerSays = (& $docker ps -q 2>&1 | Out-String).Trim()
    $LASTEXITCODE -eq 0
}
if (-not (DockerUp)) {
    $exe = First @("$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe", "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe")
    if (-not $exe) { Fail 'Docker не запущен, и Docker Desktop не найден. Запустите его сами и повторите.' }
    Write-Host 'Запускаю Docker Desktop, жду до 3 минут...'
    Start-Process $exe
    for ($i = 0; $i -lt 60 -and -not (DockerUp); $i++) { Start-Sleep 3 }
    if (-not (DockerUp)) { Fail "Docker не отвечает: $dockerSays" }
}
Write-Host 'Docker работает.'

# ---------- Сервер ----------
Step 'Сервер: сборка и запуск'
# IP этого компьютера: по нему страница «Подключение» рисует QR для телефонов.
try {
    $route = Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Sort-Object RouteMetric | Select-Object -First 1
    $env:LAN_IP = (Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex | Select-Object -First 1).IPAddress
} catch { Warn 'не узнал IP компьютера; впишите его на странице «Подключение».' }
Push-Location $ServerDir
& $docker compose up -d --build
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) { Fail 'сервер не собрался, причина выше.' }
$ok = $false
for ($i = 0; $i -lt 60 -and -not $ok; $i++) {
    try { $ok = (Invoke-RestMethod 'http://localhost:3000/api/sync/hello' -TimeoutSec 3).app -eq 'dnd-helper' } catch { Start-Sleep 2 }
}
if (-not $ok) { Fail 'сервер запущен, но не отвечает на http://localhost:3000. Смотрите: docker compose logs app' }
Write-Host 'Сервер отвечает.'
Start-Process 'http://localhost:3000'

# ---------- Java и Android SDK ----------
$java = First @($(if ($env:JAVA_HOME) { "$env:JAVA_HOME\bin\java.exe" }), 'D:\android studio\jbr\bin\java.exe', "$env:ProgramFiles\Android\Android Studio\jbr\bin\java.exe", "$env:LOCALAPPDATA\Programs\Android Studio\jbr\bin\java.exe")
if ($java) { $env:JAVA_HOME = Split-Path (Split-Path $java) }
elseif (-not (Get-Command java -ErrorAction SilentlyContinue)) { Fail 'нет Java 17+. Поставьте Android Studio или JDK и повторите. Сервер уже работает.' }
$sdk = First @($env:ANDROID_HOME, "$env:LOCALAPPDATA\Android\Sdk")
if ($sdk) { $env:ANDROID_HOME = $sdk }
$adb = "$sdk\platform-tools\adb.exe"
$emu = "$sdk\emulator\emulator.exe"
function Phone { (& $adb devices) | Where-Object { $_ -match '^(emulator-\d+)\s+device' } | ForEach-Object { $Matches[1] } | Select-Object -First 1 }

# Эмулятор грузится, пока идёт сборка. Уже запущенный (в том числе внутри Android Studio) берём как есть.
$phone = $sdk -and (Test-Path $adb)
if ($phone -and -not (Phone)) {
    $avd = if (Test-Path $emu) { & $emu -list-avds | Where-Object { $_ -match '^[\w.-]+$' } | Select-Object -First 1 }
    if ($avd) { Write-Host "Запускаю эмулятор $avd"; Start-Process $emu -ArgumentList '-avd', $avd }
    else { Warn 'нет виртуального телефона: создайте его в Android Studio (Device Manager). Пока будет только веб-версия.'; $phone = $false }
}

# ---------- Клиент ----------
function Gradle($task) {
    Push-Location $ClientDir
    & "$ClientDir\gradlew.bat" $task --console=plain | Out-Host
    $r = $LASTEXITCODE
    Pop-Location
    $r -eq 0
}

if ($phone) {
    Step 'Клиент: приложение для Android'
    if (Gradle ':androidApp:assembleDebug') {
        $dev = $null
        for ($i = 0; $i -lt 60; $i++) {
            $dev = Phone
            if ($dev -and "$(& $adb -s $dev shell getprop sys.boot_completed)".Trim() -eq '1') { break }
            $dev = $null
            Start-Sleep 3
        }
        if ($dev) {
            & $adb -s $dev install -r "$ClientDir\androidApp\build\outputs\apk\debug\androidApp-debug.apk" | Out-Host
            if ($LASTEXITCODE -eq 0) {
                # 10.0.2.2 — так эмулятор видит этот компьютер.
                & $adb -s $dev shell "am start -a android.intent.action.VIEW -d 'dndtracker://join?host=10.0.2.2:3000&key=$keyUrl' dnd.tracker.debug" | Out-Host
            } else { Warn 'приложение не установилось в эмулятор, причина выше.' }
        } else { Warn 'эмулятор не загрузился за 3 минуты.' }
    } else { Warn 'приложение для Android не собралось, причина выше.' }
}

Step 'Клиент: веб-версия (первый раз около 5 минут)'
$dist = "$ClientDir\webApp\build\dist\wasmJs\productionExecutable"
if ((Gradle ':webApp:wasmJsBrowserDistribution') -and (Test-Path "$dist\index.html")) {
    # Точная копия сборки: файлы прошлых сборок из data\player убираются.
    robocopy $dist "$ServerDir\data\player" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { Warn 'веб-версия собралась, но не скопировалась в data\player.' }
    else { Start-Process "http://localhost:3000/player?key=$keyUrl" }
} else { Warn 'веб-версия не собралась, причина выше. На сервере остаётся прежняя.' }

Step 'Готово'
Write-Host 'Мастер:          http://localhost:3000'
Write-Host 'Игрок, браузер:  http://localhost:3000/player'
if ($env:LAN_IP) { Write-Host "Игрок, телефон:  QR на странице «Подключение» (адрес $env:LAN_IP)" }
Write-Host 'Выключить сервер: docker compose down в папке сервера'
exit 0

param()
$ErrorActionPreference = 'Stop'

function Wait-Docker {
  while ($true) {
    try { docker info | Out-Null; break } catch { Start-Sleep -Seconds 5 }
  }
}

function Build-Frontend {
  Push-Location "frontend"
  $env:VITE_API_BASE_URL = "/api"
  npm run build
  Pop-Location
}

function Start-MySQL {
  docker compose up -d mysql
}

function Wait-MySQL {
  for ($i=0; $i -lt 60; $i++) {
    $tcp = Test-NetConnection -ComputerName 'localhost' -Port 3306 -WarningAction SilentlyContinue
    if ($tcp.TcpTestSucceeded) { Start-Sleep -Seconds 5; return }
    Start-Sleep -Seconds 2
  }
  throw "MySQL indisponible"
}

function Migrate-Data {
  $env:DB_HOST = "localhost"
  $env:DB_PORT = "3306"
  $env:DB_USER = "app"
  $env:DB_PASSWORD = "app_password"
  $env:DB_DATABASE = "gestioneolienne"
  node "backend/migrate_sqlite_to_mysql.js"
}

function Up-Stack {
  docker compose up -d
  docker compose ps
}

Wait-Docker
Build-Frontend
Start-MySQL
Wait-MySQL
Migrate-Data
Up-Stack
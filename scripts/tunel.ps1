#requires -Version 5.1
<#
.SYNOPSIS
    Levanta el tunel SSH al Postgres del VPS (127.0.0.1:15432 -> 5432).

.DESCRIPTION
    Arranca `ssh -N -L` en segundo plano con keepalive y comprueba que el
    puerto local queda escuchando. Si ya hay un tunel activo, no hace nada.

.PARAMETER Status
    Muestra si el tunel esta activo y que proceso lo mantiene.

.PARAMETER Stop
    Cierra el tunel.

.PARAMETER Restart
    Cierra el tunel actual y levanta uno nuevo.

.EXAMPLE
    .\scripts\tunel.ps1
    .\scripts\tunel.ps1 -Status
    .\scripts\tunel.ps1 -Restart
    .\scripts\tunel.ps1 -Stop
#>
[CmdletBinding()]
param(
    [switch]$Status,
    [switch]$Stop,
    [switch]$Restart
)

$ErrorActionPreference = 'Stop'

# --- Configuracion -----------------------------------------------------------
$SshUser     = 'kynari'
$SshHost     = '2.25.78.19'
$LocalPort   = 15432
$RemoteHost  = '127.0.0.1'
$RemotePort  = 5432
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$LogFile     = Join-Path $env:TEMP 'laverde-tunnel.log'

function Get-TunnelListeners {
    Get-NetTCPConnection -LocalPort $LocalPort -State Listen -ErrorAction SilentlyContinue
}

function Get-TunnelProcesses {
    Get-CimInstance Win32_Process -Filter "Name = 'ssh.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match "[-]L\s+$LocalPort`:" }
}

function Show-Status {
    $listeners = @(Get-TunnelListeners)
    if ($listeners.Count -eq 0) {
        Write-Host "Tunel: DETENIDO (puerto $LocalPort libre)" -ForegroundColor Yellow
        return $false
    }

    $pids = $listeners | Select-Object -ExpandProperty OwningProcess -Unique
    Write-Host "Tunel: ACTIVO" -ForegroundColor Green
    foreach ($procId in $pids) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        Write-Host ("  PID {0} ({1}) -> {2}:{3}" -f $procId, $proc.ProcessName, $LocalPort, $RemotePort)
    }
    $listeners | Select-Object LocalAddress, LocalPort, OwningProcess | Format-Table -AutoSize
    return $true
}

function Stop-Tunnel {
    $pids = @(
        @(Get-TunnelListeners) | Select-Object -ExpandProperty OwningProcess -Unique
        @(Get-TunnelProcesses) | Select-Object -ExpandProperty ProcessId
    ) | Where-Object { $_ } | Sort-Object -Unique

    if ($pids.Count -eq 0) {
        Write-Host "No habia ningun tunel activo." -ForegroundColor Yellow
        return
    }

    foreach ($procId in $pids) {
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        Write-Host "Proceso $procId cerrado."
    }
    Start-Sleep -Milliseconds 700
}

function Test-Database {
    if (-not (Test-Path (Join-Path $ProjectRoot '.env'))) { return }
    if (-not (Test-Path (Join-Path $ProjectRoot 'node_modules\pg'))) { return }

    $code = @'
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 8000 });
c.connect()
  .then(() => c.query('select current_database() as d, current_user as u'))
  .then((r) => { console.log('Base OK: ' + r.rows[0].d + ' (usuario ' + r.rows[0].u + ')'); return c.end(); })
  .catch((e) => { console.error('Base FALLO: ' + (e.code || '') + ' ' + e.message); process.exit(1); });
'@

    Push-Location $ProjectRoot
    try {
        & node --env-file=.env -e $code
        if ($LASTEXITCODE -ne 0) { Write-Host "El tunel escucha, pero la base no respondio." -ForegroundColor Yellow }
    }
    catch {
        Write-Host "No se pudo verificar la base ($($_.Exception.Message))." -ForegroundColor Yellow
    }
    finally {
        Pop-Location
    }
}

function Start-Tunnel {
    if (Get-TunnelListeners) {
        Write-Host "Ya hay un tunel activo en el puerto $LocalPort. Usa -Restart para recrearlo." -ForegroundColor Yellow
        [void](Show-Status)
        return
    }

    if (Test-Path $LogFile) { Remove-Item $LogFile -Force -ErrorAction SilentlyContinue }

    $sshArgs = @(
        '-N', '-T'
        '-o', 'ExitOnForwardFailure=yes'
        '-o', 'BatchMode=yes'
        '-o', 'ServerAliveInterval=30'
        '-o', 'ServerAliveCountMax=3'
        '-o', 'TCPKeepAlive=yes'
        '-L', "${LocalPort}:${RemoteHost}:${RemotePort}"
        "${SshUser}@${SshHost}"
    )

    Write-Host "Levantando tunel $LocalPort -> ${RemoteHost}:${RemotePort} en $SshHost ..."
    $process = Start-Process -FilePath 'ssh' -ArgumentList $sshArgs -WindowStyle Hidden -PassThru `
        -RedirectStandardError $LogFile -RedirectStandardOutput "$LogFile.out"

    $deadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
        if ($process.HasExited) { break }
        if (Get-TunnelListeners) { break }
        Start-Sleep -Milliseconds 500
    }

    if (-not (Get-TunnelListeners)) {
        Write-Host "No se pudo abrir el tunel." -ForegroundColor Red
        if ($process.HasExited) { Write-Host "ssh termino con codigo $($process.ExitCode)." -ForegroundColor Red }
        if (Test-Path $LogFile) {
            Write-Host "--- log de ssh ---" -ForegroundColor DarkGray
            Get-Content $LogFile | Select-Object -Last 20
        }
        exit 1
    }

    Write-Host "Tunel ACTIVO (PID $($process.Id))." -ForegroundColor Green
    Test-Database
}

# --- Main --------------------------------------------------------------------
if ($Status) { [void](Show-Status); exit 0 }
if ($Stop)   { Stop-Tunnel; exit 0 }
if ($Restart) { Stop-Tunnel; Start-Tunnel; exit 0 }
Start-Tunnel

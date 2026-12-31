export function buildWindowsPowerShellScript(endpointOrigin: string, tokenPlaceholder = 'PASTE_NODE_KEY_HERE'): string {
  return `# ============================================================================
# Windows Workstation Heartbeat Agent for Command Center
# Run on Windows PC #1 and Windows PC #2 (PowerShell 5.1+ or PowerShell 7+)
# Detects power state, LAN IP, CPU/RAM/Disk, active Git repo/branch, & services
# ============================================================================

param(
  [string]$ServerUrl = "${endpointOrigin}",
  [string]$NodeToken = "${tokenPlaceholder}",
  [string]$ProjectsRoot = "$HOME\\source\\repos"
)

$ErrorActionPreference = "SilentlyContinue"

# 1. System & Network Telemetry
$osInfo = Get-CimInstance Win32_OperatingSystem
$cpuLoad = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
if ($null -eq $cpuLoad) { $cpuLoad = 0 }

$totalMem = [double]$osInfo.TotalVisibleMemorySize
$freeMem  = [double]$osInfo.FreePhysicalMemory
$ramPct   = if ($totalMem -gt 0) { [math]::Round((($totalMem - $freeMem) / $totalMem) * 100, 1) } else { 0 }

$sysDrive = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
$diskPct  = if ($sysDrive -and $sysDrive.Size -gt 0) {
  [math]::Round((([double]$sysDrive.Size - [double]$sysDrive.FreeSpace) / [double]$sysDrive.Size) * 100, 1)
} else { 0 }

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } |
  Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $lanIp) { $lanIp = "127.0.0.1" }

$uptimeSpan = (Get-Date) - $osInfo.LastBootUpTime
$uptimeText = "{0}d {1}h {2}m" -f $uptimeSpan.Days, $uptimeSpan.Hours, $uptimeSpan.Minutes

# 2. Detect Antigravity Desktop App / CLI Daemon
$agyProc = Get-Process -Name "Antigravity", "agy" -ErrorAction SilentlyContinue
$agyMode = if ($agyProc) { "Antigravity Active (Remote Control Ready)" } else { "Standby (No local agy process)" }

# 3. Scan ProjectsRoot for Most Recently Active Git Repository & Branch
$activeProject = ""
$activeBranch  = ""
if (Test-Path $ProjectsRoot) {
  $latestGit = Get-ChildItem -Path $ProjectsRoot -Directory |
    Where-Object { Test-Path (Join-Path $_.FullName ".git") } |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1

  if ($latestGit) {
    $activeProject = $latestGit.Name
    $activeBranch = (git -C $latestGit.FullName rev-parse --abbrev-ref HEAD 2>$null)
    if (-not $activeBranch) { $activeBranch = "main" }
  }
}

# 4. Detect Running Local Dev Ports & Services
$watchedPorts = @{
  3000  = "Web Dev Server (:3000)"
  5173  = "Vite Frontend (:5173)"
  8000  = "Python / FastAPI (:8000)"
  8080  = "HTTP Service (:8080)"
  8501  = "Streamlit App (:8501)"
  8888  = "Jupyter Lab (:8888)"
  5432  = "PostgreSQL (:5432)"
  11434 = "Local LLM / Ollama (:11434)"
}

$services = @()
$listeners = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue
foreach ($port in $watchedPorts.Keys) {
  $hit = $listeners | Where-Object { $_.LocalPort -eq $port } | Select-Object -First 1
  if ($hit) {
    $procName = (Get-Process -Id $hit.OwningProcess -ErrorAction SilentlyContinue).ProcessName
    $services += @{
      name   = $watchedPorts[$port]
      port   = $port
      status = "running"
      kind   = "port"
      detail = if ($procName) { "PID $($hit.OwningProcess) ($procName)" } else { "Listening" }
    }
  }
}

if ($agyProc) {
  $services += @{
    name   = "Antigravity Agent Host"
    port   = 0
    status = "running"
    kind   = "agent"
    detail = "$($agyProc.Count) process(es) active"
  }
}

$payload = @{
  powerState      = "online"
  lanIp           = "$lanIp"
  osVersion       = "$($osInfo.Caption) ($($osInfo.Version))"
  activeProject   = "$activeProject"
  activeBranch    = "$activeBranch"
  antigravityMode = "$agyMode"
  cpuPercent      = [math]::Round($cpuLoad, 1)
  ramPercent      = $ramPct
  diskPercent     = $diskPct
  uptimeText      = "$uptimeText"
  services        = $services
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post \`
  -Uri "$ServerUrl/api/telemetry/heartbeat" \`
  -Headers @{ Authorization = "Bearer $NodeToken" } \`
  -ContentType "application/json" \`
  -Body $payload

# Optional: Register to run every 1 minute in Windows Task Scheduler:
# schtasks /Create /SC MINUTE /MO 1 /TN "AntigravityHeartbeat" /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\\Scripts\\windows-heartbeat.ps1" /F`;
}

export function buildSynologyBashScript(endpointOrigin: string, tokenPlaceholder = 'PASTE_NAS_KEY_HERE'): string {
  return `#!/usr/bin/env bash
# ============================================================================
# Synology DSM NAS Telemetry & Container Heartbeat Script
# Schedule in Synology DSM: Control Panel -> Task Scheduler -> Create ->
# Scheduled Task -> User-defined script (Run every 1 or 5 minutes)
# ============================================================================
set -euo pipefail

SERVER_URL="${endpointOrigin}"
NODE_TOKEN="${tokenPlaceholder}"
VOLUME_PATH="/volume1"

# 1. Host, DSM Version & LAN IP
LAN_IP=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n1)
LAN_IP=\${LAN_IP:-"192.168.1.10"}

DSM_VER="Synology DSM"
if [ -f /etc.defaults/VERSION ]; then
  . /etc.defaults/VERSION
  DSM_VER="Synology DSM \${productversion:-7.2}-\${buildnumber:-0}"
fi

# 2. CPU, Memory, Uptime & Thermal Sensor
CPU_PCT=$(awk '{u=$2+$4; t=$2+$4+$5; if (NR==1){u1=u; t1=t;} else printf "%.1f", (u-u1)*100/(t-t1); }' <(grep 'cpu ' /proc/stat) <(sleep 0.4; grep 'cpu ' /proc/stat) 2>/dev/null || echo "0")
RAM_PCT=$(awk '/MemTotal/ {total=$2} /MemAvailable/ {avail=$2} END {if(total>0) printf "%.1f", ((total-avail)/total)*100; else print "0"}' /proc/meminfo)
UPTIME_TXT=$(uptime -p 2>/dev/null | sed 's/^up //' || echo "active")

TEMP_C=38
if [ -f /sys/class/thermal/thermal_zone0/temp ]; then
  RAW_T=$(cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo "38000")
  TEMP_C=$((RAW_T / 1000))
fi

# 3. Volume Capacity & mdadm RAID Pool Health
if df -BG "\${VOLUME_PATH}" >/dev/null 2>&1; then
  DISK_PCT=$(df -P "\${VOLUME_PATH}" | awk 'NR==2 {gsub("%","",$5); print $5}')
  STORAGE_SUMMARY=$(df -h "\${VOLUME_PATH}" | awk 'NR==2 {printf "%s used of %s (%s free on %s)", $3, $2, $4, $6}')
else
  DISK_PCT=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')
  STORAGE_SUMMARY=$(df -h / | awk 'NR==2 {printf "%s used of %s", $3, $2}')
fi

RAID_STATUS="Healthy (Storage Pool Online)"
if [ -f /proc/mdstat ]; then
  if grep -q "_" /proc/mdstat; then
    RAID_STATUS="DEGRADED — Check DSM Storage Manager"
  elif grep -qi "recovery\\|resync\\|reshape" /proc/mdstat; then
    RAID_STATUS="Scrubbing / Resync in progress"
  else
    ARRAYS=$(grep -c "^md" /proc/mdstat || true)
    RAID_STATUS="Healthy (\${ARRAYS} mdadm RAID array(s) optimal)"
  fi
fi

# 4. Synology Container Manager (Docker) & Core NAS Services
SERVICES_JSON="["
FIRST=1
append_svc() {
  if [ "\${FIRST}" -eq 0 ]; then SERVICES_JSON="\${SERVICES_JSON},"; fi
  FIRST=0
  SERVICES_JSON="\${SERVICES_JSON}{\\"name\\":\\"$1\\",\\"port\\":$2,\\"status\\":\\"running\\",\\"kind\\":\\"$3\\",\\"detail\\":\\"$4\\"}"
}

append_svc "DSM Web Portal" 5001 "dsm" "HTTPS Management UI"
if pgrep -x smbd >/dev/null 2>&1; then append_svc "SMB File Shares" 445 "storage" "Active LAN Shares"; fi
if pgrep -x tailscaled >/dev/null 2>&1; then append_svc "Tailscale Mesh Router" 41641 "vpn" "WireGuard Mesh Active"; fi

if command -v docker >/dev/null 2>&1; then
  while IFS='|' read -r cname cstatus; do
    [ -z "\${cname}" ] && continue
    SAFE_NAME=$(echo "\${cname}" | tr -cd 'a-zA-Z0-9_.-')
    SAFE_STATUS=$(echo "\${cstatus}" | tr -cd 'a-zA-Z0-9 ()._-' | cut -c1-48)
    append_svc "container:\${SAFE_NAME}" 0 "docker" "\${SAFE_STATUS}"
  done < <(docker ps --format '{{.Names}}|{{.Status}}' 2>/dev/null | head -n 15)
fi
SERVICES_JSON="\${SERVICES_JSON}]"

PAYLOAD=$(cat <<JSON
{
  "powerState": "online",
  "lanIp": "\${LAN_IP}",
  "osVersion": "\${DSM_VER}",
  "activeProject": "Shared NAS Backbone & Containers",
  "activeBranch": "production",
  "antigravityMode": "DSM Task Scheduler Telemetry",
  "cpuPercent": \${CPU_PCT},
  "ramPercent": \${RAM_PCT},
  "diskPercent": \${DISK_PCT},
  "tempCelsius": \${TEMP_C},
  "raidStatus": "\${RAID_STATUS}",
  "storageSummary": "\${STORAGE_SUMMARY}",
  "uptimeText": "\${UPTIME_TXT}",
  "services": \${SERVICES_JSON}
}
JSON
)

curl -fsSL -X POST "\${SERVER_URL}/api/telemetry/heartbeat" \\
  -H "Authorization: Bearer \${NODE_TOKEN}" \\
  -H "Content-Type: application/json" \\
  -d "\${PAYLOAD}" >/dev/null
echo "Synology heartbeat sent at $(date -Is)"`;
}

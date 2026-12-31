# Project & Fleet Command Center

Unified operations dashboard to review and track all active GitHub projects, monitor two networked Windows computers and a Synology DSM NAS, inspect running local services and ports, and orchestrate multi-device **Google Antigravity** workflows across Windows, Android, and LAN infrastructure.

## Core Capabilities

1. **GitHub Repository & Milestone Ledger**
   - Automatically loads public repositories and supports authenticated discovery (including private repositories via a transient, never-stored GitHub Personal Access Token or local `.env` `GITHUB_TOKEN`).
   - Track status (`In Progress`, `Running Service`, `Backlog`, `Paused`, `Completed`), priority, assigned machine, checked-out Git branch/worktree, active Antigravity surface, local port, and next milestone.
2. **Two Windows Workstations — Power, Active Repo & Service Telemetry**
   - Live status tracking (`Online · Active`, `On · Idle`, `Sleeping (WoL Ready)`, `Heartbeat Stale`, `Offline`) computed from real-time machine check-ins.
   - Mint per-computer heartbeat keys (stored only as one-way SHA-256 hashes server-side) and copy a zero-dependency PowerShell script (`windows-heartbeat.ps1`) that automatically detects active Git repositories/branches, Antigravity processes, CPU/RAM/NVMe usage, and listening dev ports (`3000`, `5173`, `8000`, `8080`, `8501`, `8888`, `5432`, `11434`).
3. **Synology DSM NAS Health & Container Console**
   - Track mdadm RAID / Storage Pool health, Volume capacity, chassis temperature, DSM uptime, and active Container Manager (Docker) services.
   - Ready-to-schedule `synology-heartbeat.sh` script for Synology DSM **Control Panel → Task Scheduler**.
4. **Google Antigravity Multi-Device Field Guide & Orchestration Checklist**
   - Actionable operational playbooks for **Google Antigravity Core** (`Orchestrator`, `Gemini Neon`, `Gemini Helium`, `/plan`, `/swarm`, `/goal`, `/teamwork`), **Antigravity Mobile on Android 14+** (Device Switcher, QR pairing, Remote Control localhost previews, live browser takeover), **Two Windows PCs** (`Enable Remote Control`, headless `agy remote-control start`, `git worktree` isolation), and **Synology LAN Architecture** (Tailscale mesh, NVMe vs. SMB storage rule, shared Postgres/Redis containers, Btrfs Git mirrors, and Wake-on-LAN).

## Local Setup (Zero Committed Secrets)

1. Copy the safe configuration templates (actual `.env` and `firebase-applet-config.json` files are gitignored so credentials and keys are never committed):
   ```bash
   cp .env.example .env
   cp firebase-applet-config.example.json firebase-applet-config.json
   ```
2. Populate `firebase-applet-config.json` with your Firebase Web App SDK configuration and named Firestore database ID.
3. Install dependencies, build the frontend bundle, and launch the server:
   ```bash
   npm install
   npm run build
   npm start
   ```
4. Open `http://localhost:8080`.

## Deploying Machine Heartbeat Agents

1. Sign in to the Command Center and click **Initialize My 2 PCs, NAS & Repos**.
2. Open **Windows PCs & Services** → click **Mint Key & PowerShell Script** on **Windows Workstation 01** and **Windows Workstation 02**. Save as `C:\Scripts\windows-heartbeat.ps1` and schedule every 1 minute:
   ```powershell
   schtasks /Create /SC MINUTE /MO 1 /TN "AntigravityHeartbeat" /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\Scripts\windows-heartbeat.ps1" /F
   ```
3. Open **Synology NAS** → click **Mint NAS Key & DSM Script** → paste the generated script into **DSM Control Panel → Task Scheduler → Create → Scheduled Task → User-defined script** running every 1–5 minutes.

export interface PlaybookSection {
  id: string;
  badge: string;
  title: string;
  summary: string;
  steps: {
    heading: string;
    detail: string;
    command?: string;
  }[];
  proTips: string[];
}

export const ANTIGRAVITY_PLAYBOOK: PlaybookSection[] = [
  {
    id: 'core-fundamentals',
    badge: '01 · Core Workflow',
    title: 'Google Antigravity Fundamentals & Agent Modes',
    summary:
      'Choose the right surface, model pairing, and slash-command workflow before dispatching multi-project work across your machines.',
    steps: [
      {
        heading: 'Pick the Right Remote Mode: Where You Type vs. Where Work Runs',
        detail:
          'Antigravity offers three distinct cross-device modes. Use Remote Control when your code, GPUs, and local dev servers live on Windows PC #1 or #2 and you want to steer them from Android or another browser. Use Remote Agents when you want cloud-hosted VMs working autonomously against GitHub while both PCs sleep. Use Connect over SSH (or agy --hub) when connecting directly into a Linux/WSL2 host or Synology container.',
      },
      {
        heading: 'Model Selection: Orchestrator, Gemini Neon, and Gemini Helium',
        detail:
          'Select Orchestrator for complex multi-file architectures—it pairs a deep planner (such as Gemini Neon or Gemini Carbon) with a fast parallel executor (Gemini Helium). Switch directly to Gemini Helium for high-frequency iterative coding, or use /plan and /grill-me to lock down architecture before editing.',
      },
      {
        heading: 'High-Leverage Slash Commands & Context (@ Mentions)',
        detail:
          'Attach exact files, folders, terminal outputs, rules, and prior conversations with @ mentions. Use /plan for step-by-step review, /goal for thorough unattended runs, /swarm for parallel workers with a verifier, /teamwork for multi-agent project sentinels, and /schedule for recurring maintenance.',
        command: '# Inside Antigravity App or CLI:\n/plan   # Review architecture before edits\n/swarm  # Split independent modules across parallel workers\n/goal   # Run thorough end-to-end verification overnight',
      },
    ],
    proTips: [
      'Commit a .gemini/ or workspace SKILL.md and rules file inside each active GitHub repo so every Windows PC and Remote Agent inherits identical conventions automatically.',
      'Check live 5-hour and weekly quota windows anytime in Settings → Models & Usage (or /usage in the CLI).',
    ],
  },
  {
    id: 'android-mobile',
    badge: '02 · Android 14+ App',
    title: 'Using Antigravity Mobile on Android',
    summary:
      'Steer both Windows workstations and cloud Remote Agents from your Android phone, review diffs on the couch, and preview localhost ports securely.',
    steps: [
      {
        heading: 'Install & Sign In with the Same Google Account',
        detail:
          'Install Antigravity Mobile on Android 14+ and sign in with the exact same personal Google Account used on your two Windows computers. Enable "Needs you" and "Finished runs" push notifications (sensitive details are automatically redacted on locked screens).',
      },
      {
        heading: 'Device Switcher & QR Code Pairing',
        detail:
          'Open the Device Switcher at the top of Antigravity Mobile to jump instantaneously between Cloud Remote Agents, Windows Workstation #1, and Windows Workstation #2. Scan the Remote Control QR code shown in your Windows App or CLI once to pair, and enable biometric host unlock.',
      },
      {
        heading: 'Diff Review, Localhost Previews & Live Browser Takeover',
        detail:
          'Tap Review Changes on Android to inspect file-by-file diffs (on Android foldables and tablets 600dp+, this opens a live two-pane split view). Tap http://localhost:<port> links in a Remote Control chat to preview your Windows dev server inside Android’s isolated in-app preview, or tap Watch live → Take control / Hand back on running browser subagent cards.',
      },
    ],
    proTips: [
      'Use the native bottom sheet in a Remote Control session on Android to Clone from GitHub, switch branches, or spin up an isolated Git worktree on either Windows PC without walking to your desk.',
      'Bookmark this Command Center URL to your Android home screen right beside Antigravity Mobile so you always know which Windows PC is awake and which repo/port it owns.',
    ],
  },
  {
    id: 'two-windows-pcs',
    badge: '03 · Two Windows PCs',
    title: 'Configuring Two Networked Windows Computers',
    summary:
      'Run both Windows machines in harmony on your home LAN without sleep disconnects, port clashes, or Git branch collisions.',
    steps: [
      {
        heading: 'Enable Remote Control & Prevent Sleep Disconnects',
        detail:
          'In the Antigravity App on both Windows PC #1 and Windows PC #2, open Settings → Environments → Enable Remote Control. Then open Settings → App Settings and enable "Keep computer awake" and "Run in background" so Remote Control tunnels stay reachable from Android.',
      },
      {
        heading: 'Always-On Headless CLI Daemon (agy remote-control start)',
        detail:
          'For headless reliability—even when the desktop window is closed—install the Antigravity CLI (agy) in PowerShell or WSL2 on each Windows PC and start the background Remote Control daemon, or enable it mid-session with /remote-control.',
        command: '# Run in PowerShell or WSL2 on Windows PC #1 and PC #2:\nagy remote-control start\n\n# Or inside an active interactive CLI session:\n/remote-control on',
      },
      {
        heading: 'Specialize Machine Roles & Isolate Git Worktrees',
        detail:
          'Assign clear roles: e.g., Windows PC #1 for frontend/UI, interactive IDE work, and browser testing; Windows PC #2 for heavy Python/ML notebooks (Jupyter :8888, Streamlit :8501), Docker stacks, and long /goal runs. Never edit the same branch on both PCs simultaneously—use distinct feature branches or git worktrees.',
        command: '# Create an isolated branch folder for a second parallel agent:\ngit worktree add ../repo-agent-task feat/agent-task',
      },
    ],
    proTips: [
      'Run the Windows PowerShell Heartbeat Agent (from the Fleet & Scripts tab) via Windows Task Scheduler at login on both PCs so this Command Center tracks power state, active Git repo, CPU/RAM, and listening ports automatically.',
      'Set per-project Permission Grants and Terminal Sandbox rules in Antigravity so unattended builds on PC #2 don’t stall waiting for routine npm/pytest approvals.',
    ],
  },
  {
    id: 'synology-orchestration',
    badge: '04 · Synology + LAN Architecture',
    title: 'Multi-Computer & Synology NAS Orchestration Architecture',
    summary:
      'Turn your always-on Synology NAS into the backbone that ties Windows PC #1, Windows PC #2, and Android together.',
    steps: [
      {
        heading: '1. Keep .git on Local NVMe — Mount Synology SMB/NFS Only for Datasets & Artifacts',
        detail:
          'Never clone active Git working trees, node_modules, or Python .venv folders onto a mapped Synology SMB network share—NTFS/SMB locking makes git status and file watchers 10–30x slower and can corrupt indexes if two PCs touch it. Clone repos onto local NVMe SSDs on each Windows PC, and map \\\\synology\\datasets and \\\\synology\\artifacts for shared data, model weights, and build outputs.',
      },
      {
        heading: '2. Centralize Shared Databases on Synology Container Manager',
        detail:
          'Instead of running duplicate PostgreSQL, Redis, or MinIO instances on both Windows PCs, host them once inside Synology DSM Container Manager (Docker). Both Windows PCs connect to your NAS LAN IP via local .env files, so switching from PC #1 to PC #2 preserves exact database state.',
      },
      {
        heading: '3. Install Tailscale on Synology + Both PCs + Android',
        detail:
          'Install the official Tailscale package from Synology Package Center (advertising your home LAN subnet if desired) plus Windows and Android clients. Every host gets a stable MagicDNS name (win-pc-1, win-pc-2, synology-nas) over encrypted WireGuard—zero router port-forwarding required.',
      },
      {
        heading: '4. Nightly Git Mirrors, Secret Hygiene & Wake-on-LAN Relay',
        detail:
          'Use Synology DSM Task Scheduler to run two lightweight jobs: (a) the Synology Heartbeat Script reporting RAID/volume/container health here every minute, and (b) a nightly git clone --mirror backup of your GitHub repos to /volume1/git-mirrors. Keep .env secrets out of Git using .env.example templates and 1Password CLI / Bitwarden Secrets, and use your always-on Synology to send Wake-on-LAN magic packets to wake either Windows PC remotely.',
        command: '# Wake sleeping Windows PC from Synology SSH / Task Scheduler:\nsynonet --wake AA:BB:CC:DD:EE:FF eth0',
      },
    ],
    proTips: [
      'Enable Btrfs snapshots on your Synology shared folders (/volume1/datasets and /volume1/git-mirrors) with 14-day retention so experimental agent runs can never permanently overwrite training data.',
      'Use Synology Reverse Proxy (Control Panel → Login Portal → Advanced) to give internal NAS services clean HTTPS subdomains on your LAN.',
    ],
  },
];

export const DEFAULT_ORCHESTRATION_CHECKLIST = [
  {
    title: 'Enable Remote Control + "Keep computer awake" in Antigravity App on Windows PC #1 and PC #2',
    category: 'antigravity_setup' as const,
    targetDevice: 'Both Windows PCs',
    notes: 'Settings → Environments → Enable Remote Control; Settings → App Settings → Keep computer awake & Run in background.',
  },
  {
    title: 'Install Antigravity Mobile on Android 14+ and pair both Windows PCs via QR code',
    category: 'antigravity_setup' as const,
    targetDevice: 'Android Phone',
    notes: 'Enable "Needs you" and "Finished runs" push notifications and verify Device Switcher lists both Windows hosts.',
  },
  {
    title: 'Deploy Windows PowerShell Heartbeat Script on Windows PC #1 and Windows PC #2',
    category: 'network_mesh' as const,
    targetDevice: 'Both Windows PCs',
    notes: 'Mint a unique Node Ingest Key per PC in the Compute & LAN tab and schedule windows-heartbeat.ps1 every 1 minute.',
  },
  {
    title: 'Configure Synology DSM Task Scheduler to push NAS RAID, volume, and Docker telemetry',
    category: 'synology_nas' as const,
    targetDevice: 'Synology NAS',
    notes: 'Mint a Node Ingest Key for synology-nas and schedule synology-heartbeat.sh every 1–2 minutes in DSM Control Panel.',
  },
  {
    title: 'Keep Git clones on local Windows NVMe SSDs; mount Synology SMB only for shared datasets & backups',
    category: 'git_workflow' as const,
    targetDevice: 'Windows PCs + Synology',
    notes: 'Avoids SMB file-watcher lag and index corruption. Use git worktrees for parallel agent branches.',
  },
  {
    title: 'Host shared PostgreSQL / Redis services on Synology Container Manager instead of duplicating per PC',
    category: 'synology_nas' as const,
    targetDevice: 'Synology NAS',
    notes: 'Point local .env DATABASE_URL on both Windows workstations to the Synology LAN/Tailscale IP.',
  },
  {
    title: 'Connect Windows PC #1, Windows PC #2, Synology NAS, and Android via Tailscale Mesh VPN',
    category: 'network_mesh' as const,
    targetDevice: 'All Devices',
    notes: 'Provides stable MagicDNS hostnames and encrypted access to internal ports away from home without router port forwarding.',
  },
  {
    title: 'Audit all active repos for .gitignore coverage on .env* and schedule nightly Git mirror backups to Synology',
    category: 'security_env' as const,
    targetDevice: 'All Repositories',
    notes: 'Commit only .env.example templates; mirror repositories nightly to /volume1/git-mirrors with Btrfs snapshots.',
  },
];

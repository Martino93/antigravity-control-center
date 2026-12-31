import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  FolderGit2,
  HardDrive,
  KeyRound,
  Laptop,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  auth,
  db,
  ensureSignedInWithGoogle,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  isEmbeddedIframe,
  normalizeLocalhostOrigin,
  OperationType,
} from './firebase';
import {
  AgentSurface,
  ComputeNode,
  GitHubCatalogRepo,
  NodeServiceItem,
  NodeType,
  OrchestrationCategory,
  OrchestrationTask,
  PowerState,
  ProjectPriority,
  ProjectStatus,
  TrackedProject,
} from './types';
import { ANTIGRAVITY_PLAYBOOK, DEFAULT_ORCHESTRATION_CHECKLIST } from './data/antigravityGuide';
import { buildSynologyBashScript, buildWindowsPowerShellScript } from './data/scriptTemplates';

type ActiveTab = 'overview' | 'projects' | 'nodes' | 'nas' | 'guide';

const SURFACE_LABELS: Record<AgentSurface, string> = {
  none: 'Unassigned',
  windows_app: 'Windows Antigravity App',
  agy_cli_daemon: 'agy Headless CLI Daemon',
  remote_control_android: 'Android Remote Control',
  cloud_remote_agent: 'Cloud Remote Agent',
  synology_container: 'Synology Container',
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  in_progress: 'In Progress',
  running_service: 'Running Service',
  backlog: 'Backlog',
  paused: 'Paused',
  completed: 'Completed',
};

function parseServices(servicesJson: string): NodeServiceItem[] {
  try {
    const parsed = JSON.parse(servicesJson || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatRelativeTime(iso: string): string {
  if (!iso) return 'Never';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

function evaluateNodeLiveness(node: ComputeNode): {
  label: string;
  badgeClass: string;
  isLive: boolean;
} {
  if (node.powerState === 'offline') {
    return { label: 'Offline', badgeClass: 'badge-offline', isLive: false };
  }
  if (node.powerState === 'sleeping') {
    return { label: 'Sleeping (WoL Ready)', badgeClass: 'badge-amber', isLive: false };
  }
  const ageMs = Date.now() - (Date.parse(node.lastHeartbeatAt) || 0);
  if (node.tokenPreview && ageMs > 10 * 60 * 1000) {
    return { label: 'Heartbeat Stale', badgeClass: 'badge-crimson', isLive: false };
  }
  if (node.powerState === 'idle') {
    return { label: 'On · Idle', badgeClass: 'badge-sky', isLive: true };
  }
  return { label: 'Online · Active', badgeClass: 'badge-online', isLive: true };
}

function meterClass(pct: number): string {
  if (pct >= 88) return 'meter-fill crit';
  if (pct >= 72) return 'meter-fill warn';
  return 'meter-fill';
}

const PREVIEW_TEMPLATE_NODES: ComputeNode[] = [
  {
    id: 'preview-win-1',
    ownerId: '',
    slug: 'windows-pc-1',
    name: 'Windows Workstation 01',
    nodeType: 'windows_pc',
    lanIp: '192.168.1.41',
    osVersion: 'Windows 11 Pro 24H2',
    powerState: 'online',
    activeProject: 'FutureLearningHub',
    activeBranch: 'feat/interactive-modules',
    antigravityMode: 'App + Remote Control Enabled',
    cpuPercent: 28,
    ramPercent: 54,
    diskPercent: 46,
    tempCelsius: 49,
    raidStatus: 'N/A',
    storageSummary: '920 GB / 2.0 TB NVMe',
    uptimeText: '3d 11h 20m',
    servicesJson: JSON.stringify([
      { name: 'Antigravity Agent Host', port: 0, status: 'running', kind: 'agent', detail: 'Remote Control paired' },
      { name: 'Jupyter Lab (:8888)', port: 8888, status: 'running', kind: 'port', detail: 'Python 3.12 venv' },
      { name: 'Vite Frontend (:5173)', port: 5173, status: 'running', kind: 'port', detail: 'HMR active' },
    ]),
    tokenPreview: '',
    lastHeartbeatAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'preview-win-2',
    ownerId: '',
    slug: 'windows-pc-2',
    name: 'Windows Workstation 02',
    nodeType: 'windows_pc',
    lanIp: '192.168.1.42',
    osVersion: 'Windows 11 Pro 24H2 (WSL2)',
    powerState: 'idle',
    activeProject: 'ENGR296',
    activeBranch: 'main',
    antigravityMode: 'agy Headless Daemon (agy remote-control start)',
    cpuPercent: 12,
    ramPercent: 39,
    diskPercent: 38,
    tempCelsius: 43,
    raidStatus: 'N/A',
    storageSummary: '760 GB / 2.0 TB NVMe',
    uptimeText: '6d 04h 12m',
    servicesJson: JSON.stringify([
      { name: 'Antigravity CLI Daemon', port: 0, status: 'running', kind: 'agent', detail: 'Headless tunnel ready' },
      { name: 'Streamlit App (:8501)', port: 8501, status: 'running', kind: 'port', detail: 'Analytics preview' },
    ]),
    tokenPreview: '',
    lastHeartbeatAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'preview-nas',
    ownerId: '',
    slug: 'synology-nas',
    name: 'Synology DSM Server',
    nodeType: 'synology_nas',
    lanIp: '192.168.1.10',
    osVersion: 'Synology DSM 7.2.2',
    powerState: 'online',
    activeProject: 'Shared NAS Backbone & Containers',
    activeBranch: 'production',
    antigravityMode: 'DSM Task Scheduler Telemetry',
    cpuPercent: 16,
    ramPercent: 48,
    diskPercent: 53,
    tempCelsius: 37,
    raidStatus: 'Healthy (SHR-1 · All Drives Optimal)',
    storageSummary: '6.4 TB used of 12.0 TB (/volume1 Btrfs)',
    uptimeText: '42d 18h 05m',
    servicesJson: JSON.stringify([
      { name: 'DSM Web Portal', port: 5001, status: 'running', kind: 'dsm', detail: 'HTTPS Admin' },
      { name: 'SMB File Shares', port: 445, status: 'running', kind: 'storage', detail: 'datasets & git-mirrors' },
      { name: 'Tailscale Mesh Router', port: 41641, status: 'running', kind: 'vpn', detail: 'LAN subnet router' },
      { name: 'container:postgres-shared', port: 5432, status: 'running', kind: 'docker', detail: 'Up 6 weeks' },
    ]),
    tokenPreview: '',
    lastHeartbeatAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [showStandaloneSignInLink, setShowStandaloneSignInLink] = useState(isEmbeddedIframe());
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [playbookSectionId, setPlaybookSectionId] = useState<string>(ANTIGRAVITY_PLAYBOOK[0].id);

  // Public GitHub catalog (safe before login)
  const [githubUser, setGithubUser] = useState('Martino93');
  const [catalogRepos, setCatalogRepos] = useState<GitHubCatalogRepo[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Authenticated Firestore state
  const [projects, setProjects] = useState<TrackedProject[]>([]);
  const [nodes, setNodes] = useState<ComputeNode[]>([]);
  const [tasks, setTasks] = useState<OrchestrationTask[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [machineFilter, setMachineFilter] = useState<string>('all');

  // UI Feedback & Modals
  const [bannerMessage, setBannerMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string>('');

  // Modals
  const [editingProject, setEditingProject] = useState<Partial<TrackedProject> | null>(null);
  const [editingNode, setEditingNode] = useState<Partial<ComputeNode> | null>(null);
  const [scriptModalNode, setScriptModalNode] = useState<{
    node: ComputeNode;
    mintedToken?: string;
  } | null>(null);
  const [showGitHubSyncModal, setShowGitHubSyncModal] = useState(false);
  const [transientGitHubPat, setTransientGitHubPat] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<OrchestrationCategory>('antigravity_setup');
  const [newTaskDevice, setNewTaskDevice] = useState('Both Windows PCs');

  useEffect(() => {
    normalizeLocalhostOrigin();
  }, []);

  // Load public GitHub repositories for Martino93 immediately on mount
  const fetchPublicGitHubRepos = async (targetUser: string, forceRefresh = false) => {
    setLoadingCatalog(true);
    try {
      const qs = new URLSearchParams({
        username: targetUser,
        ...(forceRefresh ? { refresh: '1' } : {}),
      });
      const res = await fetch(`/api/github/repos?${qs.toString()}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.repos)) {
        setCatalogRepos(data.repos);
      } else {
        setErrorMessage(data.error || 'Could not load public GitHub repositories.');
      }
    } catch {
      setErrorMessage('Network error while contacting GitHub catalog endpoint.');
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    fetchPublicGitHubRepos('Martino93');
  }, []);

  // Scoped Firestore listeners strictly inside onAuthStateChanged
  useEffect(() => {
    let unsubProjects: (() => void) | null = null;
    let unsubNodes: (() => void) | null = null;
    let unsubTasks: (() => void) | null = null;

    const cleanupListeners = () => {
      unsubProjects?.();
      unsubNodes?.();
      unsubTasks?.();
      unsubProjects = null;
      unsubNodes = null;
      unsubTasks = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      cleanupListeners();
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setProjects([]);
        setNodes([]);
        setTasks([]);
        return;
      }

      const projectsQuery = query(
        collection(db, 'projects'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubProjects = onSnapshot(
        projectsQuery,
        (snap) => {
          const list: TrackedProject[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TrackedProject, 'id'>),
          }));
          list.sort((a, b) => (b.lastPushedAt || b.updatedAt).localeCompare(a.lastPushedAt || a.updatedAt));
          setProjects(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
      );

      const nodesQuery = query(collection(db, 'nodes'), where('ownerId', '==', currentUser.uid));
      unsubNodes = onSnapshot(
        nodesQuery,
        (snap) => {
          const list: ComputeNode[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ComputeNode, 'id'>),
          }));
          list.sort((a, b) => a.slug.localeCompare(b.slug));
          setNodes(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'nodes')
      );

      const tasksQuery = query(
        collection(db, 'orchestrationTasks'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubTasks = onSnapshot(
        tasksQuery,
        (snap) => {
          const list: OrchestrationTask[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OrchestrationTask, 'id'>),
          }));
          list.sort((a, b) => Number(a.completed) - Number(b.completed));
          setTasks(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orchestrationTasks')
      );
    });

    return () => {
      cleanupListeners();
      unsubAuth();
    };
  }, []);

  const handleSignInClick = async () => {
    setErrorMessage('');
    try {
      await ensureSignedInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain' ||
        isEmbeddedIframe()
      ) {
        setShowStandaloneSignInLink(true);
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Google Sign-In could not complete in this window. Open in a full browser tab to sign in.'
      );
    }
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2200);
    } catch {
      setBannerMessage('Clipboard permission blocked; select and copy manually.');
    }
  };

  // Bootstrap home fleet (2 Windows PCs + Synology NAS + Checklist + Public GitHub Repos)
  const handleBootstrapWorkspace = async () => {
    setErrorMessage('');
    setBusyAction('bootstrap');
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);

      if (nodes.length === 0) {
        for (const tmpl of PREVIEW_TEMPLATE_NODES) {
          const docId = `${activeUser.uid.slice(0, 10)}_${tmpl.slug}`;
          batch.set(doc(db, 'nodes', docId), {
            ownerId: activeUser.uid,
            slug: tmpl.slug,
            name: tmpl.name,
            nodeType: tmpl.nodeType,
            lanIp: tmpl.lanIp,
            osVersion: tmpl.osVersion,
            powerState: tmpl.powerState,
            activeProject: tmpl.activeProject,
            activeBranch: tmpl.activeBranch,
            antigravityMode: tmpl.antigravityMode,
            cpuPercent: tmpl.cpuPercent,
            ramPercent: tmpl.ramPercent,
            diskPercent: tmpl.diskPercent,
            tempCelsius: tmpl.tempCelsius,
            raidStatus: tmpl.raidStatus,
            storageSummary: tmpl.storageSummary,
            uptimeText: tmpl.uptimeText,
            servicesJson: tmpl.servicesJson,
            tokenPreview: '',
            lastHeartbeatAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      if (tasks.length === 0) {
        DEFAULT_ORCHESTRATION_CHECKLIST.forEach((item, idx) => {
          const docId = `${activeUser.uid.slice(0, 10)}_task_${idx + 1}`;
          batch.set(doc(db, 'orchestrationTasks', docId), {
            ownerId: activeUser.uid,
            title: item.title.slice(0, 200),
            category: item.category,
            targetDevice: item.targetDevice.slice(0, 100),
            completed: false,
            notes: item.notes.slice(0, 1000),
            updatedAt: nowIso,
          });
        });
      }

      const existingNames = new Set(projects.map((p) => p.repoName.toLowerCase()));
      catalogRepos.slice(0, 40).forEach((repo, index) => {
        if (existingNames.has(repo.repoName.toLowerCase())) return;
        const safeSlug = repo.repoName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 70);
        const docId = `${activeUser.uid.slice(0, 10)}_repo_${safeSlug}`;
        const isRecent = index < 3;
        batch.set(doc(db, 'projects', docId), {
          ownerId: activeUser.uid,
          repoName: repo.repoName.slice(0, 140),
          fullName: repo.fullName.slice(0, 200),
          repoUrl: repo.repoUrl.slice(0, 500),
          description: (repo.description || '').slice(0, 1000),
          language: (repo.language || 'Unspecified').slice(0, 80),
          visibility: repo.visibility === 'private' ? 'private' : 'public',
          status: isRecent ? 'in_progress' : 'backlog',
          priority: index === 0 ? 'high' : 'medium',
          assignedNodeId: index === 0 ? 'windows-pc-1' : index === 1 ? 'windows-pc-2' : '',
          assignedNodeLabel:
            index === 0
              ? 'Windows Workstation 01'
              : index === 1
                ? 'Windows Workstation 02'
                : '',
          activeBranch: (repo.defaultBranch || 'main').slice(0, 140),
          agentSurface: index === 0 ? 'windows_app' : index === 1 ? 'agy_cli_daemon' : 'none',
          servicePort: 0,
          nextAction: isRecent ? 'Review open milestones & assign feature worktree' : '',
          notes: '',
          lastPushedAt: (repo.lastPushedAt || nowIso).slice(0, 64),
          updatedAt: nowIso,
        });
      });

      await batch.commit();
      setBannerMessage(
        'Initialized Windows Workstation 01, Windows Workstation 02, Synology DSM Server, orchestration checklist, and GitHub repositories.'
      );
    } catch (err) {
      if (String(err).includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'bootstrap');
      }
      setErrorMessage(err instanceof Error ? err.message : 'Failed to initialize workspace.');
    } finally {
      setBusyAction('');
    }
  };

  // Sync public + optional private GitHub repos into private Firestore projects
  const handleAuthenticatedGitHubSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setBusyAction('gh-sync');
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const idToken = await activeUser.getIdToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      };
      if (transientGitHubPat.trim()) {
        headers['x-github-pat'] = transientGitHubPat.trim();
      }

      const res = await fetch('/api/github/discover', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: githubUser }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'GitHub discovery failed.');
      }

      const discovered: GitHubCatalogRepo[] = Array.isArray(data.repos) ? data.repos : [];
      const existingByRepo = new Map(projects.map((p) => [p.repoName.toLowerCase(), p]));
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);

      discovered.slice(0, 100).forEach((repo) => {
        const existing = existingByRepo.get(repo.repoName.toLowerCase());
        const safeSlug = repo.repoName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 70);
        const docId = existing ? existing.id : `${activeUser.uid.slice(0, 10)}_repo_${safeSlug}`;
        batch.set(doc(db, 'projects', docId), {
          ownerId: activeUser.uid,
          repoName: repo.repoName.slice(0, 140),
          fullName: repo.fullName.slice(0, 200),
          repoUrl: repo.repoUrl.slice(0, 500),
          description: (repo.description || existing?.description || '').slice(0, 1000),
          language: (repo.language || existing?.language || 'Unspecified').slice(0, 80),
          visibility: repo.visibility === 'private' ? 'private' : 'public',
          status: existing?.status || 'backlog',
          priority: existing?.priority || 'medium',
          assignedNodeId: existing?.assignedNodeId || '',
          assignedNodeLabel: existing?.assignedNodeLabel || '',
          activeBranch: (existing?.activeBranch || repo.defaultBranch || 'main').slice(0, 140),
          agentSurface: existing?.agentSurface || 'none',
          servicePort: existing?.servicePort ?? 0,
          nextAction: existing?.nextAction || '',
          notes: existing?.notes || '',
          lastPushedAt: (repo.lastPushedAt || existing?.lastPushedAt || nowIso).slice(0, 64),
          updatedAt: nowIso,
        });
      });

      await batch.commit();
      setTransientGitHubPat('');
      setShowGitHubSyncModal(false);
      setBannerMessage(
        `Synced ${discovered.length} GitHub repositories (${data.includesPrivate ? 'including private repos' : 'public repos'}) into your workspace.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'GitHub sync failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject?.repoName?.trim()) return;
    setErrorMessage('');
    setBusyAction('save-project');
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const nowIso = new Date().toISOString();
      const repoName = editingProject.repoName.trim().slice(0, 140);
      const safeSlug = repoName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 70);
      const docId =
        editingProject.id && !editingProject.id.startsWith('catalog-')
          ? editingProject.id
          : `${activeUser.uid.slice(0, 10)}_repo_${safeSlug}`;

      const matchedNode = displayNodes.find(
        (n) => n.slug === editingProject.assignedNodeId || n.id === editingProject.assignedNodeId
      );

      const payload = {
        ownerId: activeUser.uid,
        repoName,
        fullName: (editingProject.fullName || `${githubUser}/${repoName}`).trim().slice(0, 200),
        repoUrl: (editingProject.repoUrl || '').trim().slice(0, 500),
        description: (editingProject.description || '').trim().slice(0, 1000),
        language: (editingProject.language || 'Unspecified').trim().slice(0, 80),
        visibility: editingProject.visibility === 'private' ? 'private' : 'public',
        status: (editingProject.status || 'in_progress') as ProjectStatus,
        priority: (editingProject.priority || 'medium') as ProjectPriority,
        assignedNodeId: (matchedNode ? matchedNode.slug : editingProject.assignedNodeId || '').slice(0, 100),
        assignedNodeLabel: (matchedNode ? matchedNode.name : editingProject.assignedNodeLabel || '').slice(0, 120),
        activeBranch: (editingProject.activeBranch || 'main').trim().slice(0, 140),
        agentSurface: (editingProject.agentSurface || 'none') as AgentSurface,
        servicePort: Math.min(65535, Math.max(0, Math.floor(Number(editingProject.servicePort) || 0))),
        nextAction: (editingProject.nextAction || '').trim().slice(0, 500),
        notes: (editingProject.notes || '').trim().slice(0, 2000),
        lastPushedAt: (editingProject.lastPushedAt || nowIso).slice(0, 64),
        updatedAt: nowIso,
      };

      await setDoc(doc(db, 'projects', docId), payload);
      setEditingProject(null);
      setBannerMessage(`Saved tracking configuration for ${repoName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'projects');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNode?.name?.trim()) return;
    setErrorMessage('');
    setBusyAction('save-node');
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const nowIso = new Date().toISOString();
      const rawSlug = (editingNode.slug || editingNode.name)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || 'host-node';
      const docId =
        editingNode.id && !editingNode.id.startsWith('preview-')
          ? editingNode.id
          : `${activeUser.uid.slice(0, 10)}_${rawSlug}`;

      const payload = {
        ownerId: activeUser.uid,
        slug: rawSlug,
        name: editingNode.name.trim().slice(0, 120),
        nodeType: (editingNode.nodeType || 'windows_pc') as NodeType,
        lanIp: (editingNode.lanIp || '').trim().slice(0, 100),
        osVersion: (editingNode.osVersion || '').trim().slice(0, 120),
        powerState: (editingNode.powerState || 'online') as PowerState,
        activeProject: (editingNode.activeProject || '').trim().slice(0, 200),
        activeBranch: (editingNode.activeBranch || '').trim().slice(0, 140),
        antigravityMode: (editingNode.antigravityMode || '').trim().slice(0, 120),
        cpuPercent: Math.min(100, Math.max(0, Number(editingNode.cpuPercent) || 0)),
        ramPercent: Math.min(100, Math.max(0, Number(editingNode.ramPercent) || 0)),
        diskPercent: Math.min(100, Math.max(0, Number(editingNode.diskPercent) || 0)),
        tempCelsius: Math.min(150, Math.max(0, Number(editingNode.tempCelsius) || 0)),
        raidStatus: (editingNode.raidStatus || 'N/A').trim().slice(0, 120),
        storageSummary: (editingNode.storageSummary || '').trim().slice(0, 200),
        uptimeText: (editingNode.uptimeText || 'Active').trim().slice(0, 120),
        servicesJson: (editingNode.servicesJson || '[]').slice(0, 8000),
        tokenPreview: (editingNode.tokenPreview || '').slice(0, 32),
        lastHeartbeatAt: nowIso,
        updatedAt: nowIso,
      };

      await setDoc(doc(db, 'nodes', docId), payload);
      setEditingNode(null);
      setBannerMessage(`Updated host telemetry & configuration for ${payload.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'nodes');
    } finally {
      setBusyAction('');
    }
  };

  const handleMintNodeKey = async (node: ComputeNode) => {
    setErrorMessage('');
    setBusyAction(`mint-${node.id}`);
    try {
      const activeUser = await ensureSignedInWithGoogle();
      let targetNodeId = node.id;

      // If clicking from uninitialized preview node, persist the node first
      if (node.id.startsWith('preview-')) {
        const nowIso = new Date().toISOString();
        targetNodeId = `${activeUser.uid.slice(0, 10)}_${node.slug}`;
        await setDoc(doc(db, 'nodes', targetNodeId), {
          ownerId: activeUser.uid,
          slug: node.slug,
          name: node.name,
          nodeType: node.nodeType,
          lanIp: node.lanIp,
          osVersion: node.osVersion,
          powerState: node.powerState,
          activeProject: node.activeProject,
          activeBranch: node.activeBranch,
          antigravityMode: node.antigravityMode,
          cpuPercent: node.cpuPercent,
          ramPercent: node.ramPercent,
          diskPercent: node.diskPercent,
          tempCelsius: node.tempCelsius,
          raidStatus: node.raidStatus,
          storageSummary: node.storageSummary,
          uptimeText: node.uptimeText,
          servicesJson: node.servicesJson,
          tokenPreview: '',
          lastHeartbeatAt: nowIso,
          updatedAt: nowIso,
        });
      }

      const idToken = await activeUser.getIdToken();
      const res = await fetch(`/api/nodes/${encodeURIComponent(targetNodeId)}/token`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate heartbeat key.');
      }

      setScriptModalNode({
        node: { ...node, id: targetNodeId, tokenPreview: data.tokenPreview },
        mintedToken: data.token,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not mint heartbeat token.');
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleChecklist = async (task: OrchestrationTask) => {
    try {
      await ensureSignedInWithGoogle();
      await updateDoc(doc(db, 'orchestrationTasks', task.id), {
        completed: !task.completed,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orchestrationTasks/${task.id}`);
    }
  };

  const handleAddChecklistTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setErrorMessage('');
    try {
      const activeUser = await ensureSignedInWithGoogle();
      const nowIso = new Date().toISOString();
      const docId = `${activeUser.uid.slice(0, 10)}_custom_${Date.now()}`;
      await setDoc(doc(db, 'orchestrationTasks', docId), {
        ownerId: activeUser.uid,
        title: newTaskTitle.trim().slice(0, 200),
        category: newTaskCategory,
        targetDevice: newTaskDevice.trim().slice(0, 100) || 'All Devices',
        completed: false,
        notes: '',
        updatedAt: nowIso,
      });
      setNewTaskTitle('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'orchestrationTasks');
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await ensureSignedInWithGoogle();
      await deleteDoc(doc(db, 'projects', projectId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}`);
    }
  };

  // Effective display datasets (live Firestore when signed in & seeded; preview + public GitHub repos before sign-in)
  const isUsingPreviewNodes = !user || nodes.length === 0;
  const displayNodes = isUsingPreviewNodes ? PREVIEW_TEMPLATE_NODES : nodes;

  const displayProjects: TrackedProject[] = useMemo(() => {
    if (user && projects.length > 0) {
      return projects;
    }
    return catalogRepos.map((repo, idx) => ({
      id: `catalog-${repo.repoName}`,
      ownerId: '',
      repoName: repo.repoName,
      fullName: repo.fullName,
      repoUrl: repo.repoUrl,
      description: repo.description,
      language: repo.language,
      visibility: repo.visibility,
      status: idx < 3 ? 'in_progress' : 'backlog',
      priority: idx === 0 ? 'high' : 'medium',
      assignedNodeId: idx === 0 ? 'windows-pc-1' : idx === 1 ? 'windows-pc-2' : '',
      assignedNodeLabel:
        idx === 0 ? 'Windows Workstation 01' : idx === 1 ? 'Windows Workstation 02' : '',
      activeBranch: repo.defaultBranch || 'main',
      agentSurface: idx === 0 ? 'windows_app' : idx === 1 ? 'agy_cli_daemon' : 'none',
      servicePort: 0,
      nextAction: '',
      notes: '',
      lastPushedAt: repo.lastPushedAt,
      updatedAt: repo.lastPushedAt,
    }));
  }, [user, projects, catalogRepos]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayProjects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (machineFilter !== 'all') {
        if (machineFilter === 'unassigned' && p.assignedNodeId) return false;
        if (machineFilter !== 'unassigned' && p.assignedNodeId !== machineFilter) return false;
      }
      if (!q) return true;
      return (
        p.repoName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.language.toLowerCase().includes(q) ||
        p.assignedNodeLabel.toLowerCase().includes(q) ||
        p.activeBranch.toLowerCase().includes(q)
      );
    });
  }, [displayProjects, searchQuery, statusFilter, machineFilter]);

  const windowsNodes = displayNodes.filter((n) => n.nodeType !== 'synology_nas');
  const nasNode =
    displayNodes.find((n) => n.nodeType === 'synology_nas') || PREVIEW_TEMPLATE_NODES[2];

  const onlineMachinesCount = displayNodes.filter((n) => evaluateNodeLiveness(n).isLive).length;
  const inProgressCount = displayProjects.filter(
    (p) => p.status === 'in_progress' || p.status === 'running_service'
  ).length;
  const runningServicesCount = displayNodes.reduce(
    (acc, n) => acc + parseServices(n.servicesJson).filter((s) => s.status === 'running').length,
    0
  );

  const activePlaybook =
    ANTIGRAVITY_PLAYBOOK.find((s) => s.id === playbookSectionId) || ANTIGRAVITY_PLAYBOOK[0];

  const serverOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080';

  return (
    <div className="app-shell">
      {/* Top Operations Header */}
      <header className="top-header">
        <div className="brand-group">
          <span className="brand-kicker">HOME LAN · ANDROID · MULTI-HOST OPERATIONS</span>
          <h1 className="brand-title">Project &amp; Fleet Command Center</h1>
          <p className="brand-subtitle">
            Track active GitHub repositories, monitor both networked Windows computers and Synology
            NAS health, and coordinate Google Antigravity sessions from desktop or Android.
          </p>
        </div>

        <div className="header-actions">
          <button
            id="btn-bootstrap-fleet"
            type="button"
            className="btn btn-primary"
            disabled={busyAction === 'bootstrap'}
            onClick={handleBootstrapWorkspace}
          >
            <Wrench size={15} />
            {user && nodes.length > 0
              ? 'Sync Public Repos'
              : 'Initialize My 2 PCs, NAS & Repos'}
          </button>

          <button
            id="btn-open-gh-sync"
            type="button"
            className="btn"
            onClick={() => setShowGitHubSyncModal(true)}
          >
            <RefreshCw size={15} className={loadingCatalog ? 'spin' : ''} />
            GitHub Sync
          </button>

          {authReady && user ? (
            <div className="user-chip">
              <span>{user.email || user.displayName}</span>
              <button
                id="btn-sign-out"
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => signOut(auth)}
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              id="btn-google-sign-in"
              type="button"
              className="btn"
              onClick={handleSignInClick}
            >
              <LogIn size={15} />
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      {/* Embedded Webview / Popup Fallback Link */}
      {showStandaloneSignInLink && !user && (
        <div className="banner" role="status">
          <span>
            Signing in inside an embedded preview frame may block Google OAuth popups. Open the
            console directly in a browser tab to sign in and save machine telemetry:
          </span>
          <a
            id="link-open-in-browser-signin"
            href={getStandaloneBrowserUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm"
          >
            <ExternalLink size={14} />
            Open in Browser to Sign In
          </a>
        </div>
      )}

      {/* Preview Mode Notice */}
      {isUsingPreviewNodes && (
        <div className="banner">
          <span>
            <strong>Blueprint Preview Active:</strong> Showing live public GitHub repositories for{' '}
            <code>{githubUser}</code> ({catalogRepos.length} loaded) paired with reference profiles
            for Windows PC #1, Windows PC #2, and your Synology NAS. Click{' '}
            <strong>Initialize My 2 PCs, NAS &amp; Repos</strong> to sign in and persist your own
            telemetry and private repos.
          </span>
        </div>
      )}

      {bannerMessage && (
        <div className="banner" role="status">
          <span>{bannerMessage}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setBannerMessage('')}
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="banner banner-error" role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setErrorMessage('')}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Fleet Telemetry Summary Strip */}
      <section className="metric-strip" aria-label="Fleet status summary">
        <div className="metric-tile">
          <span className="metric-label">Hosts Online</span>
          <div className="metric-value">
            <span>
              {onlineMachinesCount} / {displayNodes.length}
            </span>
          </div>
          <span className="metric-sub">2 Windows PCs + Synology Server</span>
        </div>

        <div className="metric-tile">
          <span className="metric-label">Projects In Progress</span>
          <div className="metric-value">
            <span>{inProgressCount}</span>
          </div>
          <span className="metric-sub">{displayProjects.length} total tracked repositories</span>
        </div>

        <div className="metric-tile">
          <span className="metric-label">Running Services</span>
          <div className="metric-value">
            <span>{runningServicesCount}</span>
          </div>
          <span className="metric-sub">Active local ports, agents &amp; containers</span>
        </div>

        <div className="metric-tile">
          <span className="metric-label">Synology NAS Health</span>
          <div className="metric-value" style={{ fontSize: '1.15rem' }}>
            <span>{nasNode.raidStatus.split('(')[0].trim() || 'Healthy'}</span>
          </div>
          <span className="metric-sub">
            {nasNode.diskPercent}% volume used · {nasNode.tempCelsius}°C
          </span>
        </div>
      </section>

      {/* Primary Section Tabs */}
      <nav className="nav-tabs" aria-label="Command Center sections">
        <button
          id="tab-btn-overview"
          type="button"
          className={`nav-tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Activity size={15} />
          Live Matrix
        </button>
        <button
          id="tab-btn-projects"
          type="button"
          className={`nav-tab ${activeTab === 'projects' ? 'active' : ''}`}
          onClick={() => setActiveTab('projects')}
        >
          <FolderGit2 size={15} />
          GitHub Repos
          <span className="tab-count">{displayProjects.length}</span>
        </button>
        <button
          id="tab-btn-nodes"
          type="button"
          className={`nav-tab ${activeTab === 'nodes' ? 'active' : ''}`}
          onClick={() => setActiveTab('nodes')}
        >
          <Laptop size={15} />
          Windows PCs &amp; Services
          <span className="tab-count">{windowsNodes.length}</span>
        </button>
        <button
          id="tab-btn-nas"
          type="button"
          className={`nav-tab ${activeTab === 'nas' ? 'active' : ''}`}
          onClick={() => setActiveTab('nas')}
        >
          <HardDrive size={15} />
          Synology NAS
        </button>
        <button
          id="tab-btn-guide"
          type="button"
          className={`nav-tab ${activeTab === 'guide' ? 'active' : ''}`}
          onClick={() => setActiveTab('guide')}
        >
          <BookOpen size={15} />
          Antigravity Guide &amp; Orchestration
        </button>
      </nav>

      {/* Main Content Stage */}
      <main className="main-stage">
        {/* TAB 1: LIVE MATRIX OVERVIEW */}
        {activeTab === 'overview' && (
          <>
            <div className="nodes-grid">
              {displayNodes.map((node) => {
                const live = evaluateNodeLiveness(node);
                const services = parseServices(node.servicesJson);
                return (
                  <article key={node.id} className="node-unit">
                    <div className="node-top">
                      <div>
                        <h2 className="node-name">
                          {node.nodeType === 'synology_nas' ? (
                            <Server size={17} />
                          ) : (
                            <Laptop size={17} />
                          )}
                          {node.name}
                        </h2>
                        <div className="node-meta">
                          {node.lanIp || 'No LAN IP'} · {node.osVersion || node.slug}
                        </div>
                      </div>
                      <span className={`status-badge ${live.badgeClass}`}>
                        <span className="dot" />
                        {live.label}
                      </span>
                    </div>

                    <div className="kv-rows">
                      <div className="kv-row">
                        <span className="kv-key">Running Project</span>
                        <span className="kv-val">
                          {node.activeProject || 'Idle / No repo checked out'}
                        </span>
                      </div>
                      <div className="kv-row">
                        <span className="kv-key">Branch / Worktree</span>
                        <span className="kv-val">{node.activeBranch || '—'}</span>
                      </div>
                      <div className="kv-row">
                        <span className="kv-key">Antigravity Mode</span>
                        <span className="kv-val">{node.antigravityMode || 'Standby'}</span>
                      </div>
                      <div className="kv-row">
                        <span className="kv-key">Last Check-In</span>
                        <span className="kv-val">{formatRelativeTime(node.lastHeartbeatAt)}</span>
                      </div>
                    </div>

                    <div className="meter-list">
                      <div className="meter-item">
                        <div className="meter-head">
                          <span>CPU</span>
                          <span>{node.cpuPercent}%</span>
                        </div>
                        <div className="meter-track">
                          <div
                            className={meterClass(node.cpuPercent)}
                            style={{ width: `${Math.min(100, node.cpuPercent)}%` }}
                          />
                        </div>
                      </div>
                      <div className="meter-item">
                        <div className="meter-head">
                          <span>RAM</span>
                          <span>{node.ramPercent}%</span>
                        </div>
                        <div className="meter-track">
                          <div
                            className={meterClass(node.ramPercent)}
                            style={{ width: `${Math.min(100, node.ramPercent)}%` }}
                          />
                        </div>
                      </div>
                      <div className="meter-item">
                        <div className="meter-head">
                          <span>DISK</span>
                          <span>{node.diskPercent}%</span>
                        </div>
                        <div className="meter-track">
                          <div
                            className={meterClass(node.diskPercent)}
                            style={{ width: `${Math.min(100, node.diskPercent)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: '0.76rem',
                          color: 'var(--text-muted)',
                          marginBottom: 6,
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        ACTIVE SERVICES ({services.length})
                      </div>
                      <div className="service-chips">
                        {services.length === 0 ? (
                          <span className="service-chip">No listening services reported</span>
                        ) : (
                          services.map((svc, idx) => (
                            <span key={`${svc.name}-${idx}`} className="service-chip">
                              <span
                                className="dot"
                                style={{
                                  background:
                                    svc.status === 'running'
                                      ? 'var(--accent-emerald)'
                                      : 'var(--text-muted)',
                                }}
                              />
                              {svc.name}
                              {svc.port > 0 ? `:${svc.port}` : ''}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setEditingNode(node)}
                      >
                        Edit Status / Project
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busyAction === `mint-${node.id}`}
                        onClick={() => handleMintNodeKey(node)}
                      >
                        <Terminal size={13} />
                        Heartbeat Agent
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Active Projects In Progress Table */}
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Active Projects Currently In Progress</h2>
                  <p className="panel-desc">
                    Repositories actively assigned to a machine, running a local service, or marked
                    in progress.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    id="btn-add-project-overview"
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setEditingProject({
                        repoName: '',
                        visibility: 'private',
                        status: 'in_progress',
                        priority: 'high',
                        activeBranch: 'main',
                        agentSurface: 'windows_app',
                        servicePort: 0,
                      })
                    }
                  >
                    <Plus size={14} />
                    Track Project
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setActiveTab('projects')}
                  >
                    View All {displayProjects.length} Repos →
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Repository</th>
                      <th>Status</th>
                      <th>Running On Machine</th>
                      <th>Branch &amp; Surface</th>
                      <th>Port</th>
                      <th>Last Push</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayProjects
                      .filter(
                        (p) =>
                          p.status === 'in_progress' ||
                          p.status === 'running_service' ||
                          Boolean(p.assignedNodeId)
                      )
                      .slice(0, 10)
                      .map((proj) => (
                        <tr key={proj.id}>
                          <td>
                            <div className="repo-primary">
                              {proj.repoUrl ? (
                                <a href={proj.repoUrl} target="_blank" rel="noopener noreferrer">
                                  {proj.repoName}
                                </a>
                              ) : (
                                proj.repoName
                              )}
                              <span className="mono-tag">{proj.visibility}</span>
                            </div>
                            {proj.description && (
                              <div className="repo-desc">{proj.description}</div>
                            )}
                            {proj.nextAction && (
                              <div
                                style={{
                                  marginTop: 4,
                                  fontSize: '0.78rem',
                                  color: 'var(--accent-amber)',
                                }}
                              >
                                Next: {proj.nextAction}
                              </div>
                            )}
                          </td>
                          <td>
                            <span
                              className={`status-badge ${
                                proj.status === 'running_service'
                                  ? 'badge-online'
                                  : 'badge-amber'
                              }`}
                            >
                              <span className="dot" />
                              {STATUS_LABELS[proj.status]}
                            </span>
                          </td>
                          <td>
                            {proj.assignedNodeLabel ? (
                              <span className="mono-tag">{proj.assignedNodeLabel}</span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>Unassigned</span>
                            )}
                          </td>
                          <td>
                            <div className="mono-tag">{proj.activeBranch || 'main'}</div>
                            <div
                              style={{
                                fontSize: '0.76rem',
                                color: 'var(--text-secondary)',
                                marginTop: 3,
                              }}
                            >
                              {SURFACE_LABELS[proj.agentSurface] || 'Unassigned'}
                            </div>
                          </td>
                          <td>
                            {proj.servicePort > 0 ? (
                              <span className="mono-tag">:{proj.servicePort}</span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            {formatRelativeTime(proj.lastPushedAt)}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setEditingProject(proj)}
                            >
                              Assign / Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Quick Cross-Device Antigravity Callout */}
            <div className="split-grid">
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">
                      <Smartphone
                        size={16}
                        style={{ verticalAlign: 'text-bottom', marginRight: 7 }}
                      />
                      Android + Two Windows PCs Quick-Start
                    </h2>
                    <p className="panel-desc">
                      How to steer both home Windows computers from Antigravity Mobile on Android.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setPlaybookSectionId('android-mobile');
                      setActiveTab('guide');
                    }}
                  >
                    Full Guide →
                  </button>
                </div>
                <div className="panel-body kv-rows">
                  <div className="kv-row">
                    <span className="kv-key">1. Windows PC #1 &amp; #2 App</span>
                    <span className="kv-val">
                      Settings → Environments → Enable Remote Control
                    </span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">2. Always-On Headless CLI</span>
                    <span className="kv-val">agy remote-control start</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">3. Android 14+ Mobile App</span>
                    <span className="kv-val">
                      Same Google Account → Pair QR → Device Switcher
                    </span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">4. Parallel Branch Safety</span>
                    <span className="kv-val">
                      git worktree add ../task-branch feat/task
                    </span>
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">
                      <HardDrive
                        size={16}
                        style={{ verticalAlign: 'text-bottom', marginRight: 7 }}
                      />
                      Synology NAS Backbone Snapshot
                    </h2>
                    <p className="panel-desc">
                      Central storage, shared databases, and Tailscale LAN router health.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setActiveTab('nas')}
                  >
                    Open NAS Console →
                  </button>
                </div>
                <div className="panel-body kv-rows">
                  <div className="kv-row">
                    <span className="kv-key">Storage Pool / RAID</span>
                    <span className="kv-val">{nasNode.raidStatus}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Volume Capacity</span>
                    <span className="kv-val">{nasNode.storageSummary}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">LAN / Mesh Endpoint</span>
                    <span className="kv-val">{nasNode.lanIp} (:5001 DSM)</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Golden Rule</span>
                    <span className="kv-val">
                      Keep .git on PC NVMe · Datasets &amp; DBs on NAS
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}

        {/* TAB 2: GITHUB REPOSITORIES & PROJECT TRACKER */}
        {activeTab === 'projects' && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">GitHub Repository &amp; Project Ledger</h2>
                <p className="panel-desc">
                  Review every repository, filter active work, and assign which computer and branch
                  owns each project.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  id="btn-sync-private-repos"
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowGitHubSyncModal(true)}
                >
                  <RefreshCw size={14} />
                  Sync Public + Private Repos
                </button>
                <button
                  id="btn-new-tracked-project"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setEditingProject({
                      repoName: '',
                      visibility: 'private',
                      status: 'in_progress',
                      priority: 'high',
                      activeBranch: 'main',
                      agentSurface: 'windows_app',
                      servicePort: 0,
                    })
                  }
                >
                  <Plus size={14} />
                  Add / Track Repo
                </button>
              </div>
            </div>

            <div className="filter-bar">
              <input
                id="input-repo-search"
                type="search"
                className="input input-search"
                placeholder="Search repositories, languages, branches, or machines..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select
                id="select-status-filter"
                className="select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses ({displayProjects.length})</option>
                <option value="in_progress">In Progress</option>
                <option value="running_service">Running Service</option>
                <option value="backlog">Backlog</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
              <select
                id="select-machine-filter"
                className="select"
                value={machineFilter}
                onChange={(e) => setMachineFilter(e.target.value)}
              >
                <option value="all">All Machines</option>
                {displayNodes.map((n) => (
                  <option key={n.slug} value={n.slug}>
                    {n.name}
                  </option>
                ))}
                <option value="unassigned">Unassigned</option>
              </select>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Repository</th>
                    <th>Language</th>
                    <th>Status</th>
                    <th>Assigned Computer</th>
                    <th>Branch &amp; Agent Mode</th>
                    <th>Port</th>
                    <th>Last Push</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.map((proj) => (
                    <tr key={proj.id}>
                      <td>
                        <div className="repo-primary">
                          {proj.repoUrl ? (
                            <a href={proj.repoUrl} target="_blank" rel="noopener noreferrer">
                              {proj.repoName}
                            </a>
                          ) : (
                            proj.repoName
                          )}
                          <span className="mono-tag">{proj.visibility}</span>
                        </div>
                        {proj.description && <div className="repo-desc">{proj.description}</div>}
                        {proj.nextAction && (
                          <div
                            style={{
                              marginTop: 4,
                              fontSize: '0.78rem',
                              color: 'var(--accent-amber)',
                            }}
                          >
                            Milestone: {proj.nextAction}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="mono-tag">{proj.language || '—'}</span>
                      </td>
                      <td>
                        <span
                          className={`status-badge ${
                            proj.status === 'running_service'
                              ? 'badge-online'
                              : proj.status === 'in_progress'
                                ? 'badge-amber'
                                : proj.status === 'completed'
                                  ? 'badge-sky'
                                  : 'badge-offline'
                          }`}
                        >
                          <span className="dot" />
                          {STATUS_LABELS[proj.status]}
                        </span>
                      </td>
                      <td>
                        {proj.assignedNodeLabel ? (
                          <span className="mono-tag">{proj.assignedNodeLabel}</span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        <span className="mono-tag">{proj.activeBranch || 'main'}</span>
                        {proj.agentSurface !== 'none' && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-secondary)',
                              marginTop: 3,
                            }}
                          >
                            {SURFACE_LABELS[proj.agentSurface]}
                          </div>
                        )}
                      </td>
                      <td>
                        {proj.servicePort > 0 ? (
                          <span className="mono-tag">:{proj.servicePort}</span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {formatRelativeTime(proj.lastPushedAt)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingProject(proj)}
                          >
                            Edit
                          </button>
                          {user && !proj.id.startsWith('catalog-') && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDeleteProject(proj.id)}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredProjects.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 32 }}>
                        No repositories match your current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: WINDOWS COMPUTERS & RUNNING SERVICES */}
        {activeTab === 'nodes' && (
          <>
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Home Network Windows Computers &amp; Active Services</h2>
                  <p className="panel-desc">
                    See which Windows PC is powered on, which Git repository and branch it is
                    running, listening dev ports, and generate its PowerShell Heartbeat Key.
                  </p>
                </div>
                <button
                  id="btn-add-compute-node"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setEditingNode({
                      name: 'Windows Workstation 03',
                      slug: 'windows-pc-3',
                      nodeType: 'windows_pc',
                      lanIp: '192.168.1.43',
                      osVersion: 'Windows 11 Pro',
                      powerState: 'online',
                      antigravityMode: 'App + Remote Control Enabled',
                      cpuPercent: 10,
                      ramPercent: 30,
                      diskPercent: 35,
                      tempCelsius: 42,
                      raidStatus: 'N/A',
                      storageSummary: '1.0 TB NVMe',
                      uptimeText: 'Just added',
                      servicesJson: '[]',
                    })
                  }
                >
                  <Plus size={14} />
                  Register Computer
                </button>
              </div>

              <div className="panel-body">
                <div className="nodes-grid">
                  {windowsNodes.map((node) => {
                    const live = evaluateNodeLiveness(node);
                    const services = parseServices(node.servicesJson);
                    return (
                      <article key={node.id} className="node-unit">
                        <div className="node-top">
                          <div>
                            <h3 className="node-name">
                              <Cpu size={17} />
                              {node.name}
                            </h3>
                            <div className="node-meta">
                              IP: {node.lanIp || 'Unset'} · {node.osVersion || 'Windows 11'}
                            </div>
                          </div>
                          <span className={`status-badge ${live.badgeClass}`}>
                            <span className="dot" />
                            {live.label}
                          </span>
                        </div>

                        <div className="kv-rows">
                          <div className="kv-row">
                            <span className="kv-key">Active Project</span>
                            <span className="kv-val">{node.activeProject || 'None'}</span>
                          </div>
                          <div className="kv-row">
                            <span className="kv-key">Git Branch</span>
                            <span className="kv-val">{node.activeBranch || '—'}</span>
                          </div>
                          <div className="kv-row">
                            <span className="kv-key">Antigravity Host Mode</span>
                            <span className="kv-val">{node.antigravityMode || 'Standby'}</span>
                          </div>
                          <div className="kv-row">
                            <span className="kv-key">Storage &amp; Uptime</span>
                            <span className="kv-val">
                              {node.storageSummary || 'Local SSD'} · {node.uptimeText || '—'}
                            </span>
                          </div>
                          <div className="kv-row">
                            <span className="kv-key">Heartbeat Key</span>
                            <span className="kv-val">
                              {node.tokenPreview ? node.tokenPreview : 'Not minted yet'}
                            </span>
                          </div>
                          <div className="kv-row">
                            <span className="kv-key">Last Telemetry Ping</span>
                            <span className="kv-val">
                              {formatRelativeTime(node.lastHeartbeatAt)}
                            </span>
                          </div>
                        </div>

                        <div className="meter-list">
                          <div className="meter-item">
                            <div className="meter-head">
                              <span>CPU</span>
                              <span>{node.cpuPercent}%</span>
                            </div>
                            <div className="meter-track">
                              <div
                                className={meterClass(node.cpuPercent)}
                                style={{ width: `${Math.min(100, node.cpuPercent)}%` }}
                              />
                            </div>
                          </div>
                          <div className="meter-item">
                            <div className="meter-head">
                              <span>RAM</span>
                              <span>{node.ramPercent}%</span>
                            </div>
                            <div className="meter-track">
                              <div
                                className={meterClass(node.ramPercent)}
                                style={{ width: `${Math.min(100, node.ramPercent)}%` }}
                              />
                            </div>
                          </div>
                          <div className="meter-item">
                            <div className="meter-head">
                              <span>NVMe</span>
                              <span>{node.diskPercent}%</span>
                            </div>
                            <div className="meter-track">
                              <div
                                className={meterClass(node.diskPercent)}
                                style={{ width: `${Math.min(100, node.diskPercent)}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <div
                            style={{
                              fontSize: '0.75rem',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-muted)',
                              marginBottom: 6,
                            }}
                          >
                            LISTENING PORTS &amp; PROCESSES ({services.length})
                          </div>
                          <div className="service-chips">
                            {services.map((s, idx) => (
                              <span key={`${s.name}-${idx}`} className="service-chip">
                                <span
                                  className="dot"
                                  style={{ background: 'var(--accent-emerald)' }}
                                />
                                {s.name} {s.detail ? `· ${s.detail}` : ''}
                              </span>
                            ))}
                            {services.length === 0 && (
                              <span className="service-chip">No active services reported</span>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyAction === `mint-${node.id}`}
                            onClick={() => handleMintNodeKey(node)}
                          >
                            <KeyRound size={13} />
                            {node.tokenPreview
                              ? 'Rotate Key & Get Script'
                              : 'Mint Key & PowerShell Script'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setEditingNode(node)}
                          >
                            Manual Update
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Reference PowerShell Script Preview */}
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">
                    Automated Windows PowerShell Telemetry Agent (windows-heartbeat.ps1)
                  </h3>
                  <p className="panel-desc">
                    Click &ldquo;Mint Key &amp; PowerShell Script&rdquo; on Windows PC #1 and PC #2
                    above to inject each computer&rsquo;s unique key, then schedule via Windows Task
                    Scheduler every 1 minute.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    copyText('win-ps1', buildWindowsPowerShellScript(serverOrigin))
                  }
                >
                  <Copy size={14} />
                  {copiedKey === 'win-ps1' ? 'Copied!' : 'Copy Script Template'}
                </button>
              </div>
              <div className="panel-body">
                <div className="code-box" style={{ marginTop: 0, maxHeight: 300 }}>
                  <pre>{buildWindowsPowerShellScript(serverOrigin)}</pre>
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 4: SYNOLOGY NAS CONSOLE */}
        {activeTab === 'nas' && (
          <>
            <div className="split-grid">
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Synology DSM Storage &amp; Hardware Status</h2>
                    <p className="panel-desc">
                      {nasNode.name} · {nasNode.lanIp} · {nasNode.osVersion}
                    </p>
                  </div>
                  <span className={`status-badge ${evaluateNodeLiveness(nasNode).badgeClass}`}>
                    <span className="dot" />
                    {evaluateNodeLiveness(nasNode).label}
                  </span>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="meter-list">
                    <div className="meter-item">
                      <div className="meter-head">
                        <span>NAS CPU</span>
                        <span>{nasNode.cpuPercent}%</span>
                      </div>
                      <div className="meter-track">
                        <div
                          className={meterClass(nasNode.cpuPercent)}
                          style={{ width: `${Math.min(100, nasNode.cpuPercent)}%` }}
                        />
                      </div>
                    </div>
                    <div className="meter-item">
                      <div className="meter-head">
                        <span>NAS RAM</span>
                        <span>{nasNode.ramPercent}%</span>
                      </div>
                      <div className="meter-track">
                        <div
                          className={meterClass(nasNode.ramPercent)}
                          style={{ width: `${Math.min(100, nasNode.ramPercent)}%` }}
                        />
                      </div>
                    </div>
                    <div className="meter-item">
                      <div className="meter-head">
                        <span>VOLUME 1</span>
                        <span>{nasNode.diskPercent}%</span>
                      </div>
                      <div className="meter-track">
                        <div
                          className={meterClass(nasNode.diskPercent)}
                          style={{ width: `${Math.min(100, nasNode.diskPercent)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="kv-rows">
                    <div className="kv-row">
                      <span className="kv-key">RAID / Storage Pool Health</span>
                      <span className="kv-val">{nasNode.raidStatus}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Volume Allocation</span>
                      <span className="kv-val">{nasNode.storageSummary}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Chassis / Thermal Sensor</span>
                      <span className="kv-val">{nasNode.tempCelsius}°C</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">System Uptime</span>
                      <span className="kv-val">{nasNode.uptimeText}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Last DSM Heartbeat</span>
                      <span className="kv-val">{formatRelativeTime(nasNode.lastHeartbeatAt)}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      id="btn-mint-nas-key"
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyAction === `mint-${nasNode.id}`}
                      onClick={() => handleMintNodeKey(nasNode)}
                    >
                      <KeyRound size={14} />
                      {nasNode.tokenPreview
                        ? 'Rotate NAS Key & DSM Script'
                        : 'Mint NAS Key & DSM Script'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setEditingNode(nasNode)}
                    >
                      Edit NAS Details
                    </button>
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Synology Container Manager &amp; LAN Services</h2>
                    <p className="panel-desc">
                      Always-on containers and services shared by Windows PC #1 and Windows PC #2.
                    </p>
                  </div>
                </div>
                <div className="panel-body">
                  <div className="kv-rows">
                    {parseServices(nasNode.servicesJson).map((svc, idx) => (
                      <div key={`${svc.name}-${idx}`} className="kv-row">
                        <span className="kv-key">
                          <span
                            className="dot"
                            style={{
                              background: 'var(--accent-emerald)',
                              marginRight: 8,
                            }}
                          />
                          <strong style={{ color: 'var(--text-primary)' }}>{svc.name}</strong>
                        </span>
                        <span className="kv-val">
                          {svc.port > 0 ? `:${svc.port} · ` : ''}
                          {svc.detail}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      marginTop: 18,
                      padding: 12,
                      background: 'var(--bg-inset)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.82rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <strong style={{ color: 'var(--text-primary)' }}>
                      Recommended Synology Shared Containers:
                    </strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      <li>
                        <code>postgres:16</code> (+ <code>pgvector</code>) — single shared database
                        for your Python/SQL projects across both Windows PCs.
                      </li>
                      <li>
                        <code>tailscale/tailscale</code> (or DSM Package Center Tailscale) — secure
                        Android + dual-PC access away from home.
                      </li>
                      <li>
                        Nightly <code>git clone --mirror</code> cron to{' '}
                        <code>/volume1/git-mirrors</code> with Btrfs snapshots enabled.
                      </li>
                    </ul>
                  </div>
                </div>
              </section>
            </div>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">
                    Synology DSM Task Scheduler Script (synology-heartbeat.sh)
                  </h3>
                  <p className="panel-desc">
                    Paste into Synology DSM Control Panel → Task Scheduler → Create → Scheduled Task
                    → User-defined script (every 1–5 minutes) to stream RAID, volume, thermal, and
                    Docker container status automatically.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => copyText('nas-sh', buildSynologyBashScript(serverOrigin))}
                >
                  <Copy size={14} />
                  {copiedKey === 'nas-sh' ? 'Copied!' : 'Copy DSM Script'}
                </button>
              </div>
              <div className="panel-body">
                <div className="code-box" style={{ marginTop: 0, maxHeight: 300 }}>
                  <pre>{buildSynologyBashScript(serverOrigin)}</pre>
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 5: GOOGLE ANTIGRAVITY FIELD GUIDE & ORCHESTRATION CHECKLIST */}
        {activeTab === 'guide' && (
          <>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Google Antigravity Multi-Device Field Guide (Desktop, Android &amp; Synology LAN)
                  </h2>
                  <p className="panel-desc">
                    Practical guidance tailored to your Android phone, two networked Windows
                    computers, and Synology server.
                  </p>
                </div>
              </div>
              <div className="panel-body">
                <div className="playbook-layout">
                  <div className="playbook-nav" role="tablist">
                    {ANTIGRAVITY_PLAYBOOK.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        className={`playbook-nav-btn ${
                          activePlaybook.id === sec.id ? 'active' : ''
                        }`}
                        onClick={() => setPlaybookSectionId(sec.id)}
                      >
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.72rem',
                            color: 'var(--accent-amber)',
                            marginBottom: 2,
                          }}
                        >
                          {sec.badge}
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{sec.title}</div>
                      </button>
                    ))}
                  </div>

                  <div>
                    <h3 style={{ margin: '0 0 6px', fontSize: '1.18rem' }}>
                      {activePlaybook.title}
                    </h3>
                    <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)' }}>
                      {activePlaybook.summary}
                    </p>

                    <div>
                      {activePlaybook.steps.map((st, idx) => (
                        <div key={idx} className="playbook-step">
                          <h4>{st.heading}</h4>
                          <p>{st.detail}</p>
                          {st.command && (
                            <div className="code-box">
                              <pre>{st.command}</pre>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        marginTop: 16,
                        padding: 14,
                        background: 'var(--bg-inset)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <div
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.74rem',
                          color: 'var(--accent-emerald)',
                          marginBottom: 6,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <ShieldCheck size={14} />
                        HIGH-LEVERAGE TIPS
                      </div>
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: 18,
                          fontSize: '0.85rem',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {activePlaybook.proTips.map((tip, i) => (
                          <li key={i} style={{ marginBottom: 5 }}>
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive Orchestration Readiness Checklist */}
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    <CheckCircle2
                      size={16}
                      style={{ verticalAlign: 'text-bottom', marginRight: 7 }}
                    />
                    Multi-Computer &amp; Synology Orchestration Checklist
                  </h2>
                  <p className="panel-desc">
                    Track your home network rollout across Windows PC #1, Windows PC #2, Synology
                    NAS, and Android.
                  </p>
                </div>
              </div>

              <div>
                {(user && tasks.length > 0
                  ? tasks
                  : DEFAULT_ORCHESTRATION_CHECKLIST.map((item, idx) => ({
                      id: `preview-task-${idx}`,
                      ownerId: '',
                      title: item.title,
                      category: item.category,
                      targetDevice: item.targetDevice,
                      completed: false,
                      notes: item.notes,
                      updatedAt: '',
                    }))
                ).map((item) => (
                  <div key={item.id} className="checklist-row">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() => {
                        if (item.id.startsWith('preview-task-')) {
                          handleBootstrapWorkspace();
                        } else {
                          handleToggleChecklist(item);
                        }
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        className={item.completed ? 'checklist-done' : ''}
                        style={{ fontWeight: 500, fontSize: '0.9rem' }}
                      >
                        {item.title}
                      </div>
                      {item.notes && (
                        <div
                          style={{
                            fontSize: '0.81rem',
                            color: 'var(--text-secondary)',
                            marginTop: 2,
                          }}
                        >
                          {item.notes}
                        </div>
                      )}
                    </div>
                    <span className="mono-tag">{item.targetDevice}</span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddChecklistTask}
                className="filter-bar"
                style={{ borderTop: '1px solid var(--border-subtle)', borderBottom: 'none' }}
              >
                <input
                  id="input-new-checklist-item"
                  type="text"
                  className="input input-search"
                  placeholder="Add a custom orchestration step or LAN milestone..."
                  maxLength={200}
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
                <select
                  className="select"
                  value={newTaskCategory}
                  onChange={(e) => setNewTaskCategory(e.target.value as OrchestrationCategory)}
                >
                  <option value="antigravity_setup">Antigravity Setup</option>
                  <option value="network_mesh">LAN &amp; Mesh</option>
                  <option value="synology_nas">Synology NAS</option>
                  <option value="git_workflow">Git Worktrees</option>
                  <option value="security_env">Secrets &amp; Backups</option>
                </select>
                <input
                  type="text"
                  className="input"
                  style={{ width: 170 }}
                  placeholder="Target device"
                  maxLength={100}
                  value={newTaskDevice}
                  onChange={(e) => setNewTaskDevice(e.target.value)}
                />
                <button type="submit" className="btn btn-sm">
                  <Plus size={14} />
                  Add Step
                </button>
              </form>
            </section>
          </>
        )}
      </main>

      {/* MODAL: EDIT / ASSIGN PROJECT */}
      {editingProject && (
        <div className="modal-backdrop" onClick={() => setEditingProject(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3 className="panel-title">
                {editingProject.id && !editingProject.id.startsWith('catalog-')
                  ? `Update ${editingProject.repoName}`
                  : 'Track & Assign GitHub Repository'}
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingProject(null)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveProject} className="panel-body">
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="proj-repo-name">Repository Name *</label>
                  <input
                    id="proj-repo-name"
                    className="input"
                    required
                    maxLength={140}
                    value={editingProject.repoName || ''}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, repoName: e.target.value })
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="proj-visibility">Visibility</label>
                  <select
                    id="proj-visibility"
                    className="select"
                    value={editingProject.visibility || 'public'}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        visibility: e.target.value as 'public' | 'private',
                      })
                    }
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="proj-status">Project Status</label>
                  <select
                    id="proj-status"
                    className="select"
                    value={editingProject.status || 'in_progress'}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        status: e.target.value as ProjectStatus,
                      })
                    }
                  >
                    <option value="in_progress">In Progress</option>
                    <option value="running_service">Running Service</option>
                    <option value="backlog">Backlog</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="proj-priority">Priority</label>
                  <select
                    id="proj-priority"
                    className="select"
                    value={editingProject.priority || 'medium'}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        priority: e.target.value as ProjectPriority,
                      })
                    }
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="proj-machine">Assigned Computer / Server</label>
                  <select
                    id="proj-machine"
                    className="select"
                    value={editingProject.assignedNodeId || ''}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, assignedNodeId: e.target.value })
                    }
                  >
                    <option value="">Unassigned</option>
                    {displayNodes.map((n) => (
                      <option key={n.slug} value={n.slug}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="proj-surface">Antigravity Surface</label>
                  <select
                    id="proj-surface"
                    className="select"
                    value={editingProject.agentSurface || 'none'}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        agentSurface: e.target.value as AgentSurface,
                      })
                    }
                  >
                    <option value="none">None / Manual</option>
                    <option value="windows_app">Windows Antigravity App</option>
                    <option value="agy_cli_daemon">agy Headless CLI Daemon</option>
                    <option value="remote_control_android">Android Remote Control</option>
                    <option value="cloud_remote_agent">Cloud Remote Agent</option>
                    <option value="synology_container">Synology Container</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="proj-branch">Active Git Branch / Worktree</label>
                  <input
                    id="proj-branch"
                    className="input"
                    maxLength={140}
                    value={editingProject.activeBranch || 'main'}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, activeBranch: e.target.value })
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="proj-port">Running Local Port (0 if none)</label>
                  <input
                    id="proj-port"
                    type="number"
                    min={0}
                    max={65535}
                    className="input"
                    value={editingProject.servicePort ?? 0}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        servicePort: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>

                <div className="form-field full">
                  <label htmlFor="proj-url">GitHub URL</label>
                  <input
                    id="proj-url"
                    className="input"
                    maxLength={500}
                    placeholder="https://github.com/Martino93/repo"
                    value={editingProject.repoUrl || ''}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, repoUrl: e.target.value })
                    }
                  />
                </div>

                <div className="form-field full">
                  <label htmlFor="proj-next">Next Milestone / Immediate Action</label>
                  <input
                    id="proj-next"
                    className="input"
                    maxLength={500}
                    placeholder="e.g., Verify API integration on Windows PC #1 and test mobile UI"
                    value={editingProject.nextAction || ''}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, nextAction: e.target.value })
                    }
                  />
                </div>

                <div className="form-field full">
                  <label htmlFor="proj-desc">Description</label>
                  <textarea
                    id="proj-desc"
                    className="textarea"
                    rows={2}
                    maxLength={1000}
                    value={editingProject.description || ''}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, description: e.target.value })
                    }
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingProject(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyAction === 'save-project'}
                >
                  Save Project Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT COMPUTE NODE / SYNOLOGY NAS */}
      {editingNode && (
        <div className="modal-backdrop" onClick={() => setEditingNode(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3 className="panel-title">Configure Host: {editingNode.name}</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingNode(null)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveNode} className="panel-body">
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="node-name">Computer / NAS Display Name *</label>
                  <input
                    id="node-name"
                    className="input"
                    required
                    maxLength={120}
                    value={editingNode.name || ''}
                    onChange={(e) => setEditingNode({ ...editingNode, name: e.target.value })}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="node-type">Platform Role</label>
                  <select
                    id="node-type"
                    className="select"
                    value={editingNode.nodeType || 'windows_pc'}
                    onChange={(e) =>
                      setEditingNode({ ...editingNode, nodeType: e.target.value as NodeType })
                    }
                  >
                    <option value="windows_pc">Windows Workstation</option>
                    <option value="synology_nas">Synology DSM NAS</option>
                    <option value="linux_host">Linux / WSL Host</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="node-power">Power &amp; Availability State</label>
                  <select
                    id="node-power"
                    className="select"
                    value={editingNode.powerState || 'online'}
                    onChange={(e) =>
                      setEditingNode({ ...editingNode, powerState: e.target.value as PowerState })
                    }
                  >
                    <option value="online">Online · Running</option>
                    <option value="idle">On · Idle</option>
                    <option value="sleeping">Sleeping (WoL Ready)</option>
                    <option value="offline">Powered Off</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="node-ip">LAN IPv4 or Tailscale MagicDNS</label>
                  <input
                    id="node-ip"
                    className="input"
                    maxLength={100}
                    placeholder="192.168.1.41"
                    value={editingNode.lanIp || ''}
                    onChange={(e) => setEditingNode({ ...editingNode, lanIp: e.target.value })}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="node-proj">Currently Running Project</label>
                  <input
                    id="node-proj"
                    className="input"
                    maxLength={200}
                    placeholder="Repository or workload name"
                    value={editingNode.activeProject || ''}
                    onChange={(e) =>
                      setEditingNode({ ...editingNode, activeProject: e.target.value })
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="node-branch">Checked-Out Branch</label>
                  <input
                    id="node-branch"
                    className="input"
                    maxLength={140}
                    value={editingNode.activeBranch || ''}
                    onChange={(e) =>
                      setEditingNode({ ...editingNode, activeBranch: e.target.value })
                    }
                  />
                </div>

                <div className="form-field full">
                  <label htmlFor="node-agy">Antigravity Mode</label>
                  <input
                    id="node-agy"
                    className="input"
                    maxLength={120}
                    placeholder="e.g., App + Remote Control Enabled, or agy remote-control start"
                    value={editingNode.antigravityMode || ''}
                    onChange={(e) =>
                      setEditingNode({ ...editingNode, antigravityMode: e.target.value })
                    }
                  />
                </div>

                {editingNode.nodeType === 'synology_nas' && (
                  <div className="form-field full">
                    <label htmlFor="node-raid">Synology RAID / Storage Pool Status</label>
                    <input
                      id="node-raid"
                      className="input"
                      maxLength={120}
                      value={editingNode.raidStatus || ''}
                      onChange={(e) =>
                        setEditingNode({ ...editingNode, raidStatus: e.target.value })
                      }
                    />
                  </div>
                )}

                <div className="form-field full">
                  <label htmlFor="node-storage">Storage Capacity Summary</label>
                  <input
                    id="node-storage"
                    className="input"
                    maxLength={200}
                    value={editingNode.storageSummary || ''}
                    onChange={(e) =>
                      setEditingNode({ ...editingNode, storageSummary: e.target.value })
                    }
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingNode(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyAction === 'save-node'}
                >
                  Save Host State
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MINTED HEARTBEAT KEY & READY-TO-RUN SCRIPT */}
      {scriptModalNode && (
        <div className="modal-backdrop" onClick={() => setScriptModalNode(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: 760 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header">
              <div>
                <h3 className="panel-title">
                  Heartbeat Agent Configured for {scriptModalNode.node.name}
                </h3>
                <p className="panel-desc">
                  This key is stored only as a one-way SHA-256 hash on the server. Copy the
                  pre-configured script below onto {scriptModalNode.node.name}.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setScriptModalNode(null)}
              >
                Done
              </button>
            </div>
            <div className="panel-body">
              {scriptModalNode.mintedToken && (
                <div
                  style={{
                    padding: '10px 12px',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 'var(--radius-sm)',
                    marginBottom: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.8rem',
                  }}
                >
                  <span style={{ wordBreak: 'break-all' }}>{scriptModalNode.mintedToken}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      copyText('minted-token', scriptModalNode.mintedToken || '')
                    }
                  >
                    <Copy size={13} />
                    {copiedKey === 'minted-token' ? 'Copied' : 'Copy Key'}
                  </button>
                </div>
              )}

              {(() => {
                const fullScript =
                  scriptModalNode.node.nodeType === 'synology_nas'
                    ? buildSynologyBashScript(
                        serverOrigin,
                        scriptModalNode.mintedToken || 'PASTE_NAS_KEY_HERE'
                      )
                    : buildWindowsPowerShellScript(
                        serverOrigin,
                        scriptModalNode.mintedToken || 'PASTE_NODE_KEY_HERE'
                      );
                return (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => copyText('modal-script', fullScript)}
                      >
                        <Copy size={14} />
                        {copiedKey === 'modal-script'
                          ? 'Copied Pre-Filled Script!'
                          : 'Copy Pre-Filled Script'}
                      </button>
                    </div>
                    <div className="code-box" style={{ marginTop: 0, maxHeight: 380 }}>
                      <pre>{fullScript}</pre>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GITHUB PUBLIC + PRIVATE REPOSITORY SYNC */}
      {showGitHubSyncModal && (
        <div className="modal-backdrop" onClick={() => setShowGitHubSyncModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Sync GitHub Repositories</h3>
                <p className="panel-desc">
                  Import public repositories by username, or supply an optional one-time read-only
                  GitHub Personal Access Token to also import private repository metadata into your
                  private workspace.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowGitHubSyncModal(false)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleAuthenticatedGitHubSync} className="panel-body">
              <div className="form-grid">
                <div className="form-field full">
                  <label htmlFor="sync-gh-user">GitHub Username</label>
                  <input
                    id="sync-gh-user"
                    className="input"
                    required
                    value={githubUser}
                    onChange={(e) => setGithubUser(e.target.value)}
                  />
                </div>
                <div className="form-field full">
                  <label htmlFor="sync-gh-pat">
                    Optional GitHub Personal Access Token (session-only, never stored)
                  </label>
                  <input
                    id="sync-gh-pat"
                    type="password"
                    autoComplete="off"
                    className="input"
                    placeholder="github_pat_... (leave blank to sync public repos only)"
                    value={transientGitHubPat}
                    onChange={(e) => setTransientGitHubPat(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    fetchPublicGitHubRepos(githubUser, true);
                    setShowGitHubSyncModal(false);
                  }}
                >
                  Refresh Public View Only
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyAction === 'gh-sync'}
                >
                  Sign In &amp; Import to Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export type ProjectStatus = 'in_progress' | 'running_service' | 'backlog' | 'paused' | 'completed';
export type ProjectPriority = 'critical' | 'high' | 'medium' | 'low';
export type AgentSurface =
  | 'none'
  | 'windows_app'
  | 'agy_cli_daemon'
  | 'remote_control_android'
  | 'cloud_remote_agent'
  | 'synology_container';

export interface GitHubCatalogRepo {
  repoName: string;
  fullName: string;
  repoUrl: string;
  description: string;
  language: string;
  visibility: 'public' | 'private';
  defaultBranch: string;
  stars: number;
  openIssues: number;
  lastPushedAt: string;
  topics: string[];
}

export interface TrackedProject {
  id: string;
  ownerId: string;
  repoName: string;
  fullName: string;
  repoUrl: string;
  description: string;
  language: string;
  visibility: 'public' | 'private';
  status: ProjectStatus;
  priority: ProjectPriority;
  assignedNodeId: string;
  assignedNodeLabel: string;
  activeBranch: string;
  agentSurface: AgentSurface;
  servicePort: number;
  nextAction: string;
  notes: string;
  lastPushedAt: string;
  updatedAt: string;
}

export interface NodeServiceItem {
  name: string;
  port: number;
  status: 'running' | 'stopped';
  kind: string;
  detail: string;
}

export type NodeType = 'windows_pc' | 'synology_nas' | 'linux_host';
export type PowerState = 'online' | 'idle' | 'sleeping' | 'offline';

export interface ComputeNode {
  id: string;
  ownerId: string;
  slug: string;
  name: string;
  nodeType: NodeType;
  lanIp: string;
  osVersion: string;
  powerState: PowerState;
  activeProject: string;
  activeBranch: string;
  antigravityMode: string;
  cpuPercent: number;
  ramPercent: number;
  diskPercent: number;
  tempCelsius: number;
  raidStatus: string;
  storageSummary: string;
  uptimeText: string;
  servicesJson: string;
  tokenPreview?: string;
  lastHeartbeatAt: string;
  updatedAt: string;
}

export type OrchestrationCategory =
  | 'network_mesh'
  | 'antigravity_setup'
  | 'synology_nas'
  | 'git_workflow'
  | 'security_env';

export interface OrchestrationTask {
  id: string;
  ownerId: string;
  title: string;
  category: OrchestrationCategory;
  targetDevice: string;
  completed: boolean;
  notes: string;
  updatedAt: string;
}

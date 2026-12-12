export type VercelDeploymentState =
  | 'READY'
  | 'BUILDING'
  | 'INITIALIZING'
  | 'QUEUED'
  | 'ERROR'
  | 'CANCELED'
  | 'UNKNOWN';

export interface VercelDeploymentItem {
  id: string;
  state: VercelDeploymentState;
  target: string | null;
  url: string | null;
  inspectorUrl: string | null;
  createdAt: string;
  commitMessage: string | null;
  commitBranch: string | null;
  commitSha: string | null;
}

export interface VercelProjectSummary {
  id: string;
  name: string;
  framework: string | null;
  productionUrl: string | null;
  latestProduction: VercelDeploymentItem | null;
  recentDeployments: VercelDeploymentItem[];
}

export type DeployProviderHealth = 'ok' | 'building' | 'degraded' | 'error' | 'unconfigured';

export interface VercelStatusResponse {
  configured: boolean;
  teamId: string | null;
  projects: VercelProjectSummary[];
  health: DeployProviderHealth;
  error: string | null;
  syncedAt: string;
}

export interface CloudflareZoneSummary {
  id: string;
  name: string;
  status: string;
  plan: string | null;
  paused: boolean;
}

export interface CloudflareWorkerSummary {
  id: string;
  name: string;
  modifiedOn: string | null;
  createdOn: string | null;
}

export interface CloudflarePagesDeploymentSummary {
  id: string;
  environment: string | null;
  status: string;
  url: string | null;
  createdAt: string | null;
  commitMessage: string | null;
  branch: string | null;
}

export interface CloudflarePagesProjectSummary {
  name: string;
  subdomain: string | null;
  productionBranch: string | null;
  latestDeployment: CloudflarePagesDeploymentSummary | null;
}

export type PermissionState = 'ok' | 'denied' | 'error' | 'skipped';

export interface CloudflareStatusResponse {
  configured: boolean;
  accountId: string | null;
  accountName: string | null;
  zones: CloudflareZoneSummary[];
  workers: CloudflareWorkerSummary[];
  pages: CloudflarePagesProjectSummary[];
  permissions: {
    zones: PermissionState;
    workers: PermissionState;
    pages: PermissionState;
    accounts: PermissionState;
  };
  warnings: string[];
  health: DeployProviderHealth;
  error: string | null;
  syncedAt: string;
}

export type UptimeStatus = 'UP' | 'DEGRADED' | 'DOWN';

export interface UptimeProbeResult {
  name: string;
  url: string;
  host: string;
  status: UptimeStatus;
  statusCode: number | null;
  latencyMs: number | null;
  method: 'HEAD' | 'GET';
  checkedAt: string;
  error: string | null;
}

export interface UptimeStatusResponse {
  probes: UptimeProbeResult[];
  health: 'up' | 'degraded' | 'down';
  checkedAt: string;
}

export interface DeploymentsOverviewResponse {
  vercel: VercelStatusResponse;
  cloudflare: CloudflareStatusResponse;
  uptime: UptimeStatusResponse;
  syncedAt: string;
}

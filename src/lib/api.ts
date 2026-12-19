import { auth } from './firebase';
import type {
  FrameworkDetectionResult,
  HelperBotProposal,
  MonitoringOverview,
  ServerDeploymentJob,
} from './types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to perform this action.');
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const api = {
  async getHealth() {
    const res = await fetch('/api/health');
    return parseJsonOrThrow<{
      status: string;
      primaryDomain: string;
      uptimeSeconds: number;
      memoryUsedPercent: number;
      geminiConfigured: boolean;
      hostingMode: string;
    }>(res);
  },

  async getMonitoringOverview(): Promise<MonitoringOverview> {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/monitoring/overview', { headers });
    return parseJsonOrThrow<MonitoringOverview>(res);
  },

  async createStaticProject(payload: {
    slug: string;
    templateId?: string;
    html?: string;
    css?: string;
    js?: string;
    title?: string;
  }) {
    const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
    const res = await fetch('/api/workshop/static', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ slug: string; detection: FrameworkDetectionResult; files: string[] }>(res);
  },

  async uploadZipProject(file: File, slug?: string) {
    const headers = await getAuthHeaders();
    const form = new FormData();
    form.append('archive', file);
    if (slug) form.append('slug', slug);
    const res = await fetch('/api/workshop/upload', {
      method: 'POST',
      headers,
      body: form,
    });
    return parseJsonOrThrow<{
      slug: string;
      fileCount: number;
      files: string[];
      detection: FrameworkDetectionResult;
    }>(res);
  },

  async inspectGitHubRepo(url: string, branch?: string) {
    const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
    const res = await fetch('/api/workshop/github', {
      method: 'POST',
      headers,
      body: JSON.stringify({ url, branch }),
    });
    return parseJsonOrThrow<{
      slug: string;
      name: string;
      description: string;
      branch: string;
      canonicalUrl: string;
      files: string[];
      detection: FrameworkDetectionResult;
    }>(res);
  },

  async startDeploy(
    slug: string,
    payload: {
      version: string;
      branchOrRef: string;
      framework: string;
      buildCommand: string;
      startCommand: string;
      port: number;
      projectName: string;
    },
  ) {
    const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/deploy`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow<{ job: ServerDeploymentJob }>(res);
  },

  async getDeployJob(jobId: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/deployments/${encodeURIComponent(jobId)}`, { headers });
    return parseJsonOrThrow<{ job: ServerDeploymentJob }>(res);
  },

  async cancelDeployJob(jobId: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/deployments/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
      headers,
    });
    return parseJsonOrThrow<{ ok: boolean }>(res);
  },

  async rollbackProject(slug: string, version: string) {
    const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/rollback`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ version }),
    });
    return parseJsonOrThrow<{ ok: boolean; version: string; healthy: boolean; url: string }>(res);
  },

  async stopProject(slug: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/stop`, {
      method: 'POST',
      headers,
    });
    return parseJsonOrThrow<{ ok: boolean; status: string }>(res);
  },

  async restartProject(slug: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/restart`, {
      method: 'POST',
      headers,
    });
    return parseJsonOrThrow<{ ok: boolean; status: string; version: string }>(res);
  },

  async checkProjectHealth(slug: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/health`, { headers });
    return parseJsonOrThrow<{
      label: 'Healthy' | 'Attention Needed' | 'Offline' | 'Unknown';
      detail: string;
      statusCode?: number;
      latencyMs: number | null;
      version?: string;
    }>(res);
  },

  async getProjectLogs(slug: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/logs`, { headers });
    return parseJsonOrThrow<{ jobs: ServerDeploymentJob[] }>(res);
  },

  async saveProjectSecret(slug: string, key: string, value: string) {
    const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/secrets`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ key, value }),
    });
    return parseJsonOrThrow<{ ok: boolean; key: string; maskedValue: string }>(res);
  },

  async deleteProjectSecret(slug: string, key: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(
      `/api/projects/${encodeURIComponent(slug)}/secrets/${encodeURIComponent(key)}`,
      { method: 'DELETE', headers },
    );
    return parseJsonOrThrow<{ ok: boolean }>(res);
  },

  async downloadBundle(slug: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/bundle`, { headers });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not download bundle.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nao-one-${slug}-bundle.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async deleteProjectFiles(slug: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/files`, {
      method: 'DELETE',
      headers,
    });
    return parseJsonOrThrow<{ ok: boolean }>(res);
  },

  async askHelperBot(
    message: string,
    context?: {
      projectName?: string;
      framework?: string;
      status?: string;
      recentLogs?: string[];
      healthSummary?: string;
    },
  ) {
    const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
    const res = await fetch('/api/helper-bot/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({ message, context }),
    });
    return parseJsonOrThrow<{ reply: string; proposal?: HelperBotProposal | null }>(res);
  },
};

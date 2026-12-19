import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowLeft,
  Download,
  ExternalLink,
  Globe,
  History,
  KeyRound,
  Plus,
  Rocket,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { generateCaddyfile, isValidEnvKey } from '../lib/engine';
import type {
  BuildingColor,
  DeploymentRecord,
  DomainRouteRecord,
  EnvKeyRecord,
  ProjectRecord,
  ServerDeploymentJob,
} from '../lib/types';
import {
  BUILDING_PALETTES,
  ConfirmDialog,
  HealthText,
  StatusText,
} from './WorldAssets';

type WorkspaceTab = 'overview' | 'deployments' | 'logs' | 'env' | 'domains' | 'advanced';

export function ProjectWorkspace({
  project,
  primaryDomain,
  deployments,
  envKeys,
  domains,
  onBack,
  onLaunch,
  onOpenLiveUrl,
  onRollback,
  onSaveEnv,
  onDeleteEnv,
  onAddDomain,
  onDeleteDomain,
  onUpdateProject,
  onDeleteProject,
}: {
  project: ProjectRecord;
  primaryDomain: string;
  deployments: DeploymentRecord[];
  envKeys: EnvKeyRecord[];
  domains: DomainRouteRecord[];
  onBack: () => void;
  onLaunch: () => void;
  onOpenLiveUrl: () => void;
  onRollback: (version: string) => Promise<void>;
  onSaveEnv: (key: string, value: string) => Promise<void>;
  onDeleteEnv: (envRecord: EnvKeyRecord) => Promise<void>;
  onAddDomain: (hostname: string, mode: 'subdomain' | 'path') => Promise<void>;
  onDeleteDomain: (domainId: string) => Promise<void>;
  onUpdateProject: (patch: Partial<ProjectRecord>) => Promise<void>;
  onDeleteProject: () => Promise<void>;
}) {
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [health, setHealth] = useState<{
    label: 'Healthy' | 'Attention Needed' | 'Offline' | 'Unknown';
    detail: string;
    latencyMs: number | null;
  } | null>(null);
  const [logs, setLogs] = useState<ServerDeploymentJob[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Env form
  const [envKey, setEnvKey] = useState('');
  const [envVal, setEnvVal] = useState('');
  const [savingEnv, setSavingEnv] = useState(false);

  // Domain form
  const [newHost, setNewHost] = useState(`${project.slug}.${primaryDomain}`);
  const [routeMode, setRouteMode] = useState<'subdomain' | 'path'>('subdomain');

  // Edit form
  const [editName, setEditName] = useState(project.name);
  const [editDesc, setEditDesc] = useState(project.description);
  const [editBuild, setEditBuild] = useState(project.buildCommand);
  const [editStart, setEditStart] = useState(project.startCommand);
  const [editPort, setEditPort] = useState(project.port);
  const [editColor, setEditColor] = useState<BuildingColor>(project.buildingColor);

  const [confirmRollback, setConfirmRollback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    void api
      .checkProjectHealth(project.slug)
      .then((h) => setHealth(h))
      .catch(() => setHealth({ label: 'Unknown', detail: 'Health check unavailable.', latencyMs: null }));
    void api
      .getProjectLogs(project.slug)
      .then((r) => setLogs(r.jobs))
      .catch(() => setLogs([]));
  }, [project.slug, project.currentVersion]);

  async function handleCheckHealth() {
    setError(null);
    try {
      const h = await api.checkProjectHealth(project.slug);
      setHealth(h);
      setFeedback(`Health checked: ${h.label}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health probe failed.');
    }
  }

  async function handleEnvSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const cleanKey = envKey.trim().toUpperCase();
    if (!isValidEnvKey(cleanKey)) {
      setError('Key must use UPPER_SNAKE_CASE (letters, digits, underscores).');
      return;
    }
    if (!envVal) {
      setError('Enter a value to store encrypted on the server.');
      return;
    }
    setSavingEnv(true);
    try {
      await onSaveEnv(cleanKey, envVal);
      setEnvKey('');
      setEnvVal('');
      setFeedback(`Saved ${cleanKey} securely. Its value is encrypted and hidden.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save secret.');
    } finally {
      setSavingEnv(false);
    }
  }

  async function handleSaveAdvanced(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await onUpdateProject({
        name: editName.trim() || project.name,
        description: editDesc.trim(),
        buildCommand: editBuild.trim(),
        startCommand: editStart.trim(),
        port: Number(editPort) || project.port,
        buildingColor: editColor,
      });
      setFeedback('Project settings updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
    }
  }

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'deployments', label: 'Deployments' },
    { id: 'logs', label: 'Logs' },
    { id: 'env', label: 'Environment' },
    { id: 'domains', label: 'Domains' },
    { id: 'advanced', label: 'Advanced' },
  ];

  const projectDomains = domains.filter((d) => d.projectId === project.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C6474] hover:text-[#1E2430]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to My Apps</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight truncate">{project.name}</h1>
            <StatusText status={project.status} />
          </div>
          <p className="mt-1 text-xs text-[#5C6474]">
            {project.framework} · {project.currentVersion} · {project.sourceType}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {project.status === 'online' && project.productionUrl.startsWith('/apps/') && (
            <button
              type="button"
              onClick={onOpenLiveUrl}
              className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
            >
              <span>Open My App</span>
              <ExternalLink className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onLaunch}
            className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            <Rocket className="h-4 w-4" />
            <span>Update / Deploy</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Project workspace sections"
        className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EBE6DA] p-1"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setFeedback(null);
              setError(null);
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-white text-[#1E2430] shadow-xs'
                : 'text-[#5C6474] hover:text-[#1E2430]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-lg border border-[#257A4B]/30 bg-[#E9F4EE] px-4 py-3 text-xs font-medium text-[#1A5936]">
          {feedback}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-4 py-3 text-xs font-medium text-[#8E1B1B]">
          {error}
        </div>
      )}

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="world-panel space-y-4 rounded-xl p-6">
            <h2 className="text-base font-bold">Application Info</h2>
            <dl className="divide-y divide-[#EBE6DA] text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5C6474]">Slug</dt>
                <dd className="font-mono text-xs">{project.slug}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5C6474]">Live / Target URL</dt>
                <dd className="font-mono text-xs truncate">
                  {project.productionUrl || `/apps/${project.slug}/`}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5C6474]">Runtime</dt>
                <dd>{project.runtimeVersion || project.framework}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5C6474]">Port</dt>
                <dd className="tabular-nums font-mono text-xs">{project.port}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5C6474]">Source</dt>
                <dd className="truncate max-w-[220px] text-xs">{project.sourceReference || project.sourceType}</dd>
              </div>
            </dl>
          </div>

          <div className="world-panel space-y-4 rounded-xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Health & Backups</h2>
              <button
                type="button"
                onClick={handleCheckHealth}
                className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Check App Health</span>
              </button>
            </div>
            <div className="rounded-lg border border-[#EBE6DA] bg-[#FAF8F3] p-4">
              <div className="text-sm font-bold">
                <HealthText label={health?.label || 'Unknown'} />
              </div>
              <p className="mt-1 text-xs text-[#5C6474]">
                {health?.detail || 'Click Check App Health to run a live probe.'}
                {health?.latencyMs !== null && health?.latencyMs !== undefined
                  ? ` · ${health.latencyMs} ms`
                  : ''}
              </p>
            </div>
            <p className="text-xs leading-relaxed text-[#5C6474]">
              Download a self-contained ZIP backup with your project files, non-root <span className="font-mono">Dockerfile</span>, and <span className="font-mono">Caddyfile</span> for independent VPS hosting.
            </p>
            <button
              type="button"
              onClick={() => api.downloadBundle(project.slug).catch((e) => setError(e.message))}
              className="world-btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Production Bundle (.zip)</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'deployments' && (
        <div className="world-panel rounded-xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <History className="h-4 w-4 text-[#5C6474]" />
              <span>Deployment History</span>
            </h2>
            <button
              type="button"
              onClick={onLaunch}
              className="world-btn-primary rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              New Deployment
            </button>
          </div>
          {deployments.length === 0 ? (
            <p className="mt-4 text-sm text-[#5C6474]">
              No deployments recorded yet. Put this project online from Launch Station.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#DFD8C8] text-xs text-[#5C6474]">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Version</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 font-semibold">Type</th>
                    <th className="py-2.5 pr-4 font-semibold">Created</th>
                    <th className="py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBE6DA]">
                  {deployments.map((d) => {
                    const isCurrent = d.version === project.currentVersion && project.status === 'online';
                    return (
                      <tr key={d.id}>
                        <td className="py-3 pr-4 font-mono text-xs tabular-nums font-semibold">
                          {d.version}
                        </td>
                        <td className="py-3 pr-4 text-xs capitalize">
                          {isCurrent ? 'Active (online)' : d.status}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#5C6474]">
                          {d.artifactType === 'live_static' ? 'Live static' : 'Container bundle'}
                        </td>
                        <td className="py-3 pr-4 text-xs tabular-nums text-[#5C6474]">
                          {new Date(d.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 text-right">
                          {!isCurrent && d.status === 'online' ? (
                            <button
                              type="button"
                              onClick={() => setConfirmRollback(d.version)}
                              className="world-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Restore</span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#5C6474]">
                              {isCurrent ? 'Live' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="space-y-4">
          {logs.length === 0 ? (
            <div className="world-panel rounded-xl p-8 text-center text-sm text-[#5C6474]">
              No server logs captured yet. Run a deployment in Launch Station to generate build logs.
            </div>
          ) : (
            logs.map((job) => (
              <div key={job.id} className="world-panel rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold">
                    {job.version} · {job.status}
                  </span>
                  <span className="font-mono text-xs text-[#5C6474] tabular-nums">
                    {new Date(job.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="mt-3 max-h-56 overflow-y-auto rounded-lg bg-[#1E2430] p-4 font-mono text-xs leading-relaxed text-[#E2E8F0]">
                  {job.logs.map((line, i) => (
                    <div key={i} className="whitespace-pre-wrap">{line}</div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'env' && (
        <div className="world-panel space-y-5 rounded-xl p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <KeyRound className="h-4 w-4 text-[#5C6474]" />
              <span>Environment Secrets</span>
            </h2>
            <p className="mt-1 text-xs text-[#5C6474]">
              Values are encrypted server-side using AES-256-GCM. After saving, secret values are never displayed again.
            </p>
          </div>

          <form onSubmit={handleEnvSubmit} className="grid gap-3 sm:grid-cols-12">
            <input
              type="text"
              value={envKey}
              onChange={(e) => setEnvKey(e.target.value.toUpperCase())}
              placeholder="API_URL"
              aria-label="Variable name"
              className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs sm:col-span-4"
            />
            <input
              type="password"
              value={envVal}
              onChange={(e) => setEnvVal(e.target.value)}
              placeholder="Secret value (write-only)"
              aria-label="Variable value"
              className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-xs sm:col-span-5"
            />
            <button
              type="submit"
              disabled={savingEnv}
              className="world-btn-primary inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold sm:col-span-3"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{savingEnv ? 'Saving...' : 'Save Secret'}</span>
            </button>
          </form>

          {envKeys.length === 0 ? (
            <p className="text-xs text-[#5C6474]">No environment variables saved yet.</p>
          ) : (
            <div className="divide-y divide-[#EBE6DA] border-t border-[#EBE6DA]">
              {envKeys.map((ek) => (
                <div key={ek.id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#1E2430]">{ek.key}</div>
                    <div className="font-mono text-[11px] text-[#5C6474]">{ek.maskedValue}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEnv(ek)}
                    aria-label={`Delete secret ${ek.key}`}
                    className="rounded-lg p-2 text-[#5C6474] hover:bg-[#C52828]/10 hover:text-[#C52828]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'domains' && (
        <div className="world-panel space-y-5 rounded-xl p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Globe className="h-4 w-4 text-[#1D5BD6]" />
              <span>Domain & Routing</span>
            </h2>
            <p className="mt-1 text-xs text-[#5C6474]">
              Local path route <span className="font-mono">/apps/{project.slug}/</span> works immediately for static sites. Wildcard subdomains (<span className="font-mono">*.{primaryDomain}</span>) require DNS records configured at your domain provider.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                await onAddDomain(newHost.trim().toLowerCase(), routeMode);
                setFeedback(`Added domain route ${newHost.trim().toLowerCase()}.`);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not add domain route.');
              }
            }}
            className="grid gap-3 sm:grid-cols-12"
          >
            <input
              type="text"
              value={newHost}
              onChange={(e) => setNewHost(e.target.value)}
              aria-label="Hostname"
              className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs sm:col-span-6"
            />
            <select
              value={routeMode}
              onChange={(e) => setRouteMode(e.target.value as 'subdomain' | 'path')}
              aria-label="Route mode"
              className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-xs sm:col-span-3"
            >
              <option value="subdomain">Subdomain</option>
              <option value="path">Path Route</option>
            </select>
            <button
              type="submit"
              className="world-btn-primary rounded-lg px-4 py-2 text-xs font-semibold sm:col-span-3"
            >
              Add Route
            </button>
          </form>

          {projectDomains.length > 0 && (
            <div className="divide-y divide-[#EBE6DA] border-t border-[#EBE6DA]">
              {projectDomains.map((dom) => (
                <div key={dom.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-[#1E2430]">{dom.hostname}</div>
                    <div className="text-[#5C6474]">
                      {dom.routeMode} · DNS: {dom.verificationStatus.replace(/_/g, ' ')} · TLS: {dom.tlsStatus.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDomain(dom.id)}
                    aria-label={`Remove domain ${dom.hostname}`}
                    className="rounded-lg p-2 text-[#5C6474] hover:bg-[#C52828]/10 hover:text-[#C52828]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="text-xs font-bold text-[#1E2430]">Generated Caddy Reverse Proxy Snippet</div>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-[#1E2430] p-4 font-mono text-xs text-[#E2E8F0]">
              {generateCaddyfile({
                primaryDomain,
                slug: project.slug,
                upstreamPort: project.port,
              })}
            </pre>
          </div>
        </div>
      )}

      {tab === 'advanced' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveAdvanced} className="world-panel space-y-4 rounded-xl p-6">
            <h2 className="text-base font-bold">Project Configuration</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pw-name" className="block text-xs font-semibold">Name</label>
                <input
                  id="pw-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pw-color" className="block text-xs font-semibold">Village Roof Color</label>
                <select
                  id="pw-color"
                  value={editColor}
                  onChange={(e) => setEditColor(e.target.value as BuildingColor)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                >
                  {Object.entries(BUILDING_PALETTES).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pw-desc" className="block text-xs font-semibold">Description</label>
                <textarea
                  id="pw-desc"
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pw-build" className="block text-xs font-semibold">Build Command</label>
                <input
                  id="pw-build"
                  value={editBuild}
                  onChange={(e) => setEditBuild(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="pw-start" className="block text-xs font-semibold">Start Command</label>
                <input
                  id="pw-start"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="pw-port" className="block text-xs font-semibold">Port</label>
                <input
                  id="pw-port"
                  type="number"
                  min={80}
                  max={65535}
                  value={editPort}
                  onChange={(e) => setEditPort(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>
            </div>
            <button type="submit" className="world-btn-primary rounded-lg px-4 py-2 text-sm font-semibold">
              Save Changes
            </button>
          </form>

          <div className="rounded-xl border border-[#C52828]/30 bg-[#C52828]/5 p-6">
            <h2 className="text-base font-bold text-[#8E1B1B]">Remove Project</h2>
            <p className="mt-1 text-xs text-[#5C6474]">
              Permanently deletes this project, all deployed versions, encrypted environment variables, and stored files.
            </p>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="mt-4 rounded-lg border border-[#8E1B1B] bg-[#C52828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A32020]"
            >
              Delete Project
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmRollback)}
        title={`Restore version ${confirmRollback}?`}
        message="This immediately switches your live application URL back to the saved artifact for this earlier version."
        confirmLabel="Restore Version"
        onCancel={() => setConfirmRollback(null)}
        onConfirm={async () => {
          if (!confirmRollback) return;
          const ver = confirmRollback;
          setConfirmRollback(null);
          try {
            await onRollback(ver);
            setFeedback(`Restored live release to ${ver}.`);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Rollback failed.');
          }
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${project.name}"?`}
        message="This permanently removes the project and all stored releases. This cannot be undone."
        confirmLabel="Delete Forever"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          await onDeleteProject();
        }}
      />
    </div>
  );
}

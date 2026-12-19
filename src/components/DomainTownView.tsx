import { useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, Globe, Plus, Trash2 } from 'lucide-react';
import { generateCaddyfile } from '../lib/engine';
import type { DomainRouteRecord, ProjectRecord } from '../lib/types';

export function DomainTownView({
  projects,
  domains,
  primaryDomain,
  onAddDomain,
  onDeleteDomain,
  onOpenProject,
  onOpenLiveUrl,
}: {
  projects: ProjectRecord[];
  domains: DomainRouteRecord[];
  primaryDomain: string;
  onAddDomain: (projectId: string, hostname: string, mode: 'subdomain' | 'path') => Promise<void>;
  onDeleteDomain: (domainId: string) => Promise<void>;
  onOpenProject: (project: ProjectRecord) => void;
  onOpenLiveUrl: (project: ProjectRecord) => void;
}) {
  const activeProjects = projects.filter((p) => p.status !== 'archived');
  const [projectId, setProjectId] = useState(activeProjects[0]?.id || '');
  const [routeMode, setRouteMode] = useState<'subdomain' | 'path'>('subdomain');
  const [hostname, setHostname] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedProject = activeProjects.find((p) => p.id === projectId) || activeProjects[0] || null;
  const effectiveHost =
    hostname.trim().toLowerCase() ||
    (selectedProject
      ? routeMode === 'subdomain'
        ? `${selectedProject.slug}.${primaryDomain}`
        : `${primaryDomain}/apps/${selectedProject.slug}`
      : '');

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!selectedProject) {
      setError('Create a project first in the Workshop.');
      return;
    }
    const cleanHost = effectiveHost.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
    if (!/^[a-z0-9.-]+$/.test(cleanHost) || cleanHost.length < 3) {
      setError('Hostname must contain only lowercase letters, numbers, dots, and hyphens.');
      return;
    }
    setSaving(true);
    try {
      await onAddDomain(selectedProject.id, cleanHost, routeMode);
      setHostname('');
      setFeedback(`Registered route ${cleanHost} for ${selectedProject.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add domain route.');
    } finally {
      setSaving(false);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unavailable in some sandboxes
    }
  }

  const combinedCaddy = activeProjects
    .slice(0, 6)
    .map((p) => generateCaddyfile({ primaryDomain, slug: p.slug, upstreamPort: p.port }))
    .join('\n');

  return (
    <div className="space-y-6">
      <section className="world-panel rounded-2xl p-6">
        <p className="text-xs font-semibold text-[#1D5BD6]">Domain Town · Website Addresses</p>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Manage your addresses</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-[#5C6474]">
          Give every project a memorable web address under <span className="font-mono text-xs text-[#1E2430]">{primaryDomain}</span>. Static sites work immediately on local path routes (<span className="font-mono text-xs">/apps/your-app/</span>). Custom subdomains and automatic HTTPS require DNS records at your domain provider.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Add Route Form */}
        <form onSubmit={handleAdd} className="world-panel space-y-4 rounded-xl p-6 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Globe className="h-4 w-4 text-[#1D5BD6]" />
            <span>Add Website Address</span>
          </h2>

          <div>
            <label htmlFor="dt-proj" className="block text-xs font-semibold">
              Application
            </label>
            <select
              id="dt-proj"
              value={projectId || activeProjects[0]?.id || ''}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={activeProjects.length === 0}
              className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
            >
              {activeProjects.length === 0 ? (
                <option value="">No projects yet</option>
              ) : (
                activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.slug})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="dt-mode" className="block text-xs font-semibold">
              Address Style
            </label>
            <select
              id="dt-mode"
              value={routeMode}
              onChange={(e) => setRouteMode(e.target.value as 'subdomain' | 'path')}
              className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
            >
              <option value="subdomain">Subdomain (e.g. app.{primaryDomain})</option>
              <option value="path">Local Path (/apps/slug/)</option>
            </select>
          </div>

          <div>
            <label htmlFor="dt-host" className="block text-xs font-semibold">
              Hostname
            </label>
            <input
              id="dt-host"
              type="text"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder={
                selectedProject ? `${selectedProject.slug}.${primaryDomain}` : `app.${primaryDomain}`
              }
              className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-3 py-2 text-xs text-[#8E1B1B]">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-lg border border-[#257A4B]/30 bg-[#E9F4EE] px-3 py-2 text-xs font-medium text-[#1A5936]">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || activeProjects.length === 0}
            className="world-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? 'Adding...' : 'Register Address'}</span>
          </button>

          <div className="rounded-lg border border-[#EBE6DA] bg-[#FAF8F3] p-4 text-xs text-[#5C6474] space-y-1.5">
            <div className="font-semibold text-[#1E2430]">External DNS records required for subdomains</div>
            <div className="font-mono text-[11px]">Type A · Host @ → YOUR_VPS_IP</div>
            <div className="font-mono text-[11px]">Type A · Host * → YOUR_VPS_IP</div>
            <p className="pt-1 text-[11px]">
              NAO ONE does not claim a subdomain is verified until DNS actually resolves to your server.
            </p>
          </div>
        </form>

        {/* Active Routes Table */}
        <div className="space-y-6 lg:col-span-7">
          <div className="world-panel rounded-xl p-6">
            <h2 className="text-base font-bold">Registered Addresses</h2>
            {domains.length === 0 ? (
              <p className="mt-3 text-sm text-[#5C6474]">
                No custom domain routes registered yet. Add a subdomain or path route on the left, or open any live static app directly below.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DFD8C8] text-[#5C6474]">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Hostname</th>
                      <th className="py-2 pr-4 font-semibold">Project</th>
                      <th className="py-2 pr-4 font-semibold">DNS / HTTPS</th>
                      <th className="py-2 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBE6DA]">
                    {domains.map((dom) => {
                      const proj = projects.find((p) => p.id === dom.projectId);
                      return (
                        <tr key={dom.id}>
                          <td className="py-3 pr-4 font-mono font-semibold text-[#1E2430]">
                            {dom.hostname}
                          </td>
                          <td className="py-3 pr-4">
                            {proj ? (
                              <button
                                type="button"
                                onClick={() => onOpenProject(proj)}
                                className="font-medium text-[#1D5BD6] hover:underline"
                              >
                                {proj.name}
                              </button>
                            ) : (
                              <span className="text-[#5C6474]">Removed</span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-[#5C6474]">
                            {dom.verificationStatus.replace(/_/g, ' ')} · {dom.tlsStatus.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void copyText(dom.id, dom.hostname)}
                              aria-label={`Copy ${dom.hostname}`}
                              className="mr-1 rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                            >
                              {copiedKey === dom.id ? (
                                <Check className="h-3.5 w-3.5 text-[#257A4B]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteDomain(dom.id)}
                              aria-label={`Delete domain ${dom.hostname}`}
                              className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#C52828]/10 hover:text-[#C52828]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Live Local Routes */}
          {activeProjects.length > 0 && (
            <div className="world-panel rounded-xl p-6">
              <h2 className="text-base font-bold">Instant Local Gateway Routes</h2>
              <div className="mt-3 divide-y divide-[#EBE6DA]">
                {activeProjects.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-[#1E2430]">{p.name}</div>
                      <div className="font-mono text-[#5C6474]">/apps/{p.slug}/</div>
                    </div>
                    {p.status === 'online' && p.productionUrl.startsWith('/apps/') ? (
                      <button
                        type="button"
                        onClick={() => onOpenLiveUrl(p)}
                        className="world-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold text-[#1E633D]"
                      >
                        <span>Open Live</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    ) : (
                      <span className="text-[#5C6474]">Not published yet</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeProjects.length > 0 && (
            <div className="world-panel rounded-xl p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Generated Caddy Reverse-Proxy Config</h2>
                <button
                  type="button"
                  onClick={() => void copyText('caddy', combinedCaddy)}
                  className="world-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
                >
                  {copiedKey === 'caddy' ? <Check className="h-3 w-3 text-[#257A4B]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'caddy' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="mt-3 max-h-56 overflow-auto rounded-lg bg-[#1E2430] p-4 font-mono text-xs text-[#E2E8F0]">
                {combinedCaddy}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

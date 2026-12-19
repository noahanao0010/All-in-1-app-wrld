import { useState, type FormEvent } from 'react';
import { ExternalLink, LogOut, ShieldCheck } from 'lucide-react';
import type { AuditLogRecord, UserProfileRecord } from '../lib/types';

export function SettingsView({
  profile,
  email,
  auditLogs,
  onSaveProfile,
  onSignOut,
}: {
  profile: UserProfileRecord;
  email: string;
  auditLogs: AuditLogRecord[];
  onSaveProfile: (patch: {
    displayName: string;
    primaryDomain: string;
    reducedMotion: boolean;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [primaryDomain, setPrimaryDomain] = useState(profile.primaryDomain);
  const [reducedMotion, setReducedMotion] = useState(profile.reducedMotion);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const cleanDomain = primaryDomain.trim().toLowerCase();
    if (!/^[a-z0-9.-]+$/.test(cleanDomain) || cleanDomain.length < 3) {
      setError('Enter a valid domain name like nao.one.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || profile.displayName,
        primaryDomain: cleanDomain,
        reducedMotion,
      });
      setFeedback('Workspace settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-[#5C6474]">
          Configure your primary domain, accessibility preferences, and review owner activity.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="world-panel space-y-5 rounded-xl p-6 lg:col-span-7">
          <h2 className="text-base font-bold">Workspace Preferences</h2>

          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold">
              Display Name
            </label>
            <input
              id="set-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-domain" className="block text-xs font-semibold">
              Primary Domain
            </label>
            <input
              id="set-domain"
              value={primaryDomain}
              onChange={(e) => setPrimaryDomain(e.target.value)}
              placeholder="nao.one"
              className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
            />
            <p className="mt-1 text-xs text-[#5C6474]">
              Used when generating subdomain previews (e.g. <span className="font-mono">myapp.{primaryDomain || 'nao.one'}</span>) and Caddy reverse-proxy snippets.
            </p>
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-[#EBE6DA] bg-[#FAF8F3] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#C7BEA9]"
            />
            <span>
              <span className="block text-sm font-semibold">Reduced Motion Mode</span>
              <span className="block text-xs text-[#5C6474]">
                Turns off decorative hover lifts and transitions across the workspace.
              </span>
            </span>
          </label>

          {feedback && (
            <div className="rounded-lg border border-[#257A4B]/30 bg-[#E9F4EE] px-4 py-2.5 text-xs font-medium text-[#1A5936]">
              {feedback}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-4 py-2.5 text-xs text-[#8E1B1B]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EBE6DA]">
            <button
              type="submit"
              disabled={saving}
              className="world-btn-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-[#C52828]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </form>

        <div className="space-y-6 lg:col-span-5">
          <div className="world-panel rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 text-[#257A4B]" />
              <span>Owner Account & DNS Checklist</span>
            </div>
            <p className="text-xs text-[#5C6474]">
              Signed in as <strong className="text-[#1E2430]">{email}</strong>
            </p>
            <div className="rounded-lg bg-[#FAF8F3] p-3.5 text-xs text-[#5C6474] space-y-1.5 border border-[#EBE6DA]">
              <div className="font-semibold text-[#1E2430]">To enable *.{primaryDomain || 'nao.one'} on your own server:</div>
              <div>1. Create an <span className="font-mono">A</span> record for <span className="font-mono">@</span> pointing to your VPS IP.</div>
              <div>2. Create a wildcard <span className="font-mono">A</span> record for <span className="font-mono">*</span> pointing to the same IP.</div>
              <div>3. Run the generated Caddyfile with Docker Compose for automatic HTTPS.</div>
            </div>
            <a
              href="/api/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
            >
              <span>Inspect OpenAPI Spec</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <section className="world-panel rounded-xl p-6">
        <h2 className="text-base font-bold">Audit Activity Log</h2>
        <p className="mt-1 text-xs text-[#5C6474]">
          Append-only record of owner actions inside NAO ONE.
        </p>
        {auditLogs.length === 0 ? (
          <p className="mt-4 text-sm text-[#5C6474]">No activity recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DFD8C8] text-[#5C6474]">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Time</th>
                  <th className="py-2 pr-4 font-semibold">Action</th>
                  <th className="py-2 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE6DA]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-[#5C6474] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-[#1E2430] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 text-[#5C6474]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

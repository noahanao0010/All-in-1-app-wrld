import { useState } from 'react';
import { ArchiveRestore, Download, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { ProjectRecord } from '../lib/types';
import { ConfirmDialog, StatusText } from './WorldAssets';

export function ArchiveHouseView({
  projects,
  onUnarchiveProject,
  onDeleteProject,
  onOpenProject,
}: {
  projects: ProjectRecord[];
  onUnarchiveProject: (project: ProjectRecord) => Promise<void>;
  onDeleteProject: (project: ProjectRecord) => Promise<void>;
  onOpenProject: (project: ProjectRecord) => void;
}) {
  const archived = projects.filter((p) => p.status === 'archived');
  const activeWithBackups = projects.filter((p) => p.status !== 'archived');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProjectRecord | null>(null);

  async function handleDownload(project: ProjectRecord) {
    setError(null);
    setBusyId(project.id);
    try {
      await api.downloadBundle(project.slug);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not export backup archive for this project.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="world-panel rounded-2xl p-6">
        <p className="text-xs font-semibold text-[#C96A08]">Archive House · Backups & Releases</p>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Backups & archived projects</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-[#5C6474]">
          Download portable ZIP backups containing your source files, <span className="font-mono text-xs">Dockerfile</span>, and <span className="font-mono text-xs">Caddyfile</span>—or restore archived projects back into your active village.
        </p>
      </section>

      {error && (
        <div role="alert" className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-4 py-3 text-xs text-[#8E1B1B]">
          {error}
        </div>
      )}

      {/* Downloadable Project Backups */}
      <section className="world-panel rounded-xl p-6">
        <h2 className="text-base font-bold">Portable Project Bundles</h2>
        <p className="mt-1 text-xs text-[#5C6474]">
          Each export includes your project files and isolated container recipes. Restore older deployed versions directly inside any project workspace.
        </p>

        {activeWithBackups.length === 0 ? (
          <p className="mt-4 text-sm text-[#5C6474]">
            No active projects to back up yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#EBE6DA]">
            {activeWithBackups.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenProject(p)}
                    className="text-sm font-bold text-[#1E2430] hover:text-[#1D5BD6]"
                  >
                    {p.name}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#5C6474]">
                    <span>{p.framework}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{p.currentVersion}</span>
                    <span aria-hidden="true">·</span>
                    <StatusText status={p.status} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProject(p)}
                    className="world-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                  >
                    View Releases
                  </button>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void handleDownload(p)}
                    className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{busyId === p.id ? 'Exporting...' : 'Download ZIP'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Archived Projects */}
      <section className="world-panel rounded-xl p-6">
        <h2 className="text-base font-bold">Archived Projects</h2>
        {archived.length === 0 ? (
          <p className="mt-3 text-sm text-[#5C6474]">
            Your archive shelf is empty. Projects you archive from My Apps rest safely here.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#EBE6DA]">
            {archived.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#1E2430]">{p.name}</div>
                  <div className="mt-0.5 text-xs text-[#5C6474]">
                    {p.framework} · {p.currentVersion} · Archived
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={async () => {
                      setBusyId(p.id);
                      try {
                        await onUnarchiveProject(p);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    <span>Restore to Village</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(p)}
                    aria-label={`Delete archived project ${p.name}`}
                    className="rounded-lg p-2 text-[#5C6474] hover:bg-[#C52828]/10 hover:text-[#C52828]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Delete archived project "${pendingDelete?.name}"?`}
        message="This permanently removes its database record, stored source files, and all deployed versions. This cannot be undone."
        confirmLabel="Delete Forever"
        danger
        busy={Boolean(pendingDelete && busyId === pendingDelete.id)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const target = pendingDelete;
          setBusyId(target.id);
          try {
            await onDeleteProject(target);
          } finally {
            setBusyId(null);
            setPendingDelete(null);
          }
        }}
      />
    </div>
  );
}

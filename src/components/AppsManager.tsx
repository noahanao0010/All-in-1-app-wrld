import { useMemo, useState } from 'react';
import {
  Archive,
  Copy,
  ExternalLink,
  LayoutGrid,
  List,
  Play,
  Rocket,
  Search,
  Square,
  Star,
  Trash2,
} from 'lucide-react';
import type { ProjectRecord, ProjectStatus } from '../lib/types';
import { BUILDING_PALETTES, ConfirmDialog, StatusText } from './WorldAssets';

type FilterTab = 'all' | 'online' | 'building' | 'failed' | 'draft' | 'archived' | 'favorites';

export function AppsManager({
  projects,
  primaryDomain,
  onOpenProject,
  onLaunchProject,
  onOpenLiveUrl,
  onToggleFavorite,
  onStopProject,
  onRestartProject,
  onArchiveProject,
  onDeleteProject,
  onDuplicateMetadata,
  onAddNew,
}: {
  projects: ProjectRecord[];
  primaryDomain: string;
  onOpenProject: (project: ProjectRecord) => void;
  onLaunchProject: (project: ProjectRecord) => void;
  onOpenLiveUrl: (project: ProjectRecord) => void;
  onToggleFavorite: (project: ProjectRecord) => Promise<void>;
  onStopProject: (project: ProjectRecord) => Promise<void>;
  onRestartProject: (project: ProjectRecord) => Promise<void>;
  onArchiveProject: (project: ProjectRecord) => Promise<void>;
  onDeleteProject: (project: ProjectRecord) => Promise<void>;
  onDuplicateMetadata?: (project: ProjectRecord) => Promise<void>;
  onAddNew: () => void;
}) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'status'>('updated');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [pendingDelete, setPendingDelete] = useState<ProjectRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (filter === 'all' && p.status === 'archived') return false;
      if (filter === 'favorites' && (!p.isFavorite || p.status === 'archived')) return false;
      if (
        filter !== 'all' &&
        filter !== 'favorites' &&
        p.status !== (filter as ProjectStatus)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.framework.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      return a.updatedAt < b.updatedAt ? 1 : -1;
    });
  }, [projects, filter, search, sortBy]);

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'All Projects' },
    { id: 'online', label: 'Online' },
    { id: 'building', label: 'Building' },
    { id: 'failed', label: 'Failed' },
    { id: 'draft', label: 'Draft' },
    { id: 'favorites', label: 'Favorites' },
    { id: 'archived', label: 'Archived' },
  ];

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Apps</h1>
          <p className="mt-1 text-sm text-[#5C6474]">
            Manage, open, restart, update, or organize every project in your world.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddNew}
          className="world-btn-primary rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          Add Project
        </button>
      </div>

      {/* Filters & Search */}
      <div className="world-panel space-y-4 rounded-xl p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C6474]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps by name, slug, or framework..."
              aria-label="Search projects"
              className="w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] py-2 pl-9 pr-3 text-sm text-[#1E2430] placeholder:text-[#5C6474]/70 focus:border-[#1D5BD6] focus:outline-none"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'status')}
            aria-label="Sort projects"
            className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm font-medium text-[#1E2430] focus:border-[#1D5BD6] focus:outline-none"
          >
            <option value="updated">Sort: Recently Updated</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="status">Sort: Status</option>
          </select>
          <div
            role="group"
            aria-label="View layout"
            className="inline-flex shrink-0 items-center rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] p-0.5 self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white text-[#1E2430] shadow-xs'
                  : 'text-[#5C6474] hover:text-[#1E2430]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-[#1E2430] shadow-xs'
                  : 'text-[#5C6474] hover:text-[#1E2430]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">List</span>
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Project status filter"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EBE6DA] p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-[#1E2430] shadow-xs'
                  : 'text-[#5C6474] hover:text-[#1E2430]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="world-panel rounded-xl px-6 py-14 text-center">
          <h2 className="text-lg font-bold">No matching projects</h2>
          <p className="mt-1.5 text-sm text-[#5C6474]">
            {projects.length === 0
              ? 'Visit the Workshop to add your first website or application.'
              : 'Try clearing your search or choosing a different status filter.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onAddNew}
              className="world-btn-primary mt-5 rounded-lg px-4 py-2.5 text-sm font-semibold"
            >
              Open Workshop
            </button>
          )}
        </div>
      ) : viewMode === 'list' ? (
        <div className="world-panel overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DFD8C8] bg-[#FAF8F3] text-[#5C6474]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Project</th>
                  <th className="px-4 py-3 font-semibold">Framework</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Address</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE6DA]">
                {filtered.map((project) => {
                  const pal = BUILDING_PALETTES[project.buildingColor] || BUILDING_PALETTES.meadow;
                  const busy = busyId === project.id;
                  const isLiveLocal =
                    project.status === 'online' && project.productionUrl.startsWith('/apps/');
                  return (
                    <tr key={project.id} className="hover:bg-[#FAF8F3]/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runAction(project.id, () => onToggleFavorite(project))}
                            aria-label={
                              project.isFavorite
                                ? `Remove ${project.name} from favorites`
                                : `Favorite ${project.name}`
                            }
                            className={`rounded p-1 ${
                              project.isFavorite ? 'text-[#C96A08]' : 'text-[#5C6474]/60 hover:text-[#1E2430]'
                            }`}
                          >
                            <Star className="h-3.5 w-3.5" fill={project.isFavorite ? 'currentColor' : 'none'} />
                          </button>
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#DFD8C8]"
                            style={{ backgroundColor: pal.wall }}
                            aria-hidden="true"
                          >
                            <span className="font-pixel text-[10px] font-bold" style={{ color: pal.accent }}>
                              {project.name.slice(0, 2).toUpperCase()}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenProject(project)}
                              className="block max-w-[200px] truncate text-left text-sm font-bold text-[#1E2430] hover:text-[#1D5BD6]"
                            >
                              {project.name}
                            </button>
                            <div className="text-[11px] tabular-nums text-[#5C6474]">
                              {project.currentVersion}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize text-[#5C6474]">{project.framework}</td>
                      <td className="px-4 py-3">
                        <StatusText status={project.status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#5C6474] max-w-[220px] truncate">
                        {project.productionUrl || `${project.slug}.${primaryDomain}`}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isLiveLocal ? (
                            <button
                              type="button"
                              onClick={() => onOpenLiveUrl(project)}
                              className="world-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onLaunchProject(project)}
                              className="world-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              <Rocket className="h-3 w-3" />
                              <span>Publish</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenProject(project)}
                            className="world-btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-medium"
                          >
                            Manage
                          </button>
                          {project.status === 'online' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runAction(project.id, () => onStopProject(project))}
                              aria-label={`Stop ${project.name}`}
                              title="Stop app"
                              className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                            >
                              <Square className="h-3.5 w-3.5" />
                            </button>
                          ) : project.status === 'stopped' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runAction(project.id, () => onRestartProject(project))}
                              aria-label={`Restart ${project.name}`}
                              title="Start app"
                              className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                          {onDuplicateMetadata && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runAction(project.id, () => onDuplicateMetadata(project))}
                              aria-label={`Duplicate metadata for ${project.name}`}
                              title="Duplicate metadata (does not clone source files)"
                              className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runAction(project.id, () => onArchiveProject(project))}
                            aria-label={
                              project.status === 'archived'
                                ? `Unarchive ${project.name}`
                                : `Archive ${project.name}`
                            }
                            title={project.status === 'archived' ? 'Restore project' : 'Archive project'}
                            className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setPendingDelete(project)}
                            aria-label={`Delete ${project.name}`}
                            title="Delete project"
                            className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#C52828]/10 hover:text-[#C52828]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((project) => {
            const pal = BUILDING_PALETTES[project.buildingColor] || BUILDING_PALETTES.meadow;
            const busy = busyId === project.id;
            const isLiveLocal = project.status === 'online' && project.productionUrl.startsWith('/apps/');
            return (
              <article key={project.id} className="world-panel flex flex-col rounded-xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#DFD8C8]"
                      style={{ backgroundColor: pal.wall }}
                      aria-hidden="true"
                    >
                      <span
                        className="font-pixel text-xs font-bold"
                        style={{ color: pal.accent }}
                      >
                        {project.name.slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project)}
                        className="block max-w-full truncate text-left text-base font-bold text-[#1E2430] hover:text-[#1D5BD6]"
                      >
                        {project.name}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#5C6474]">
                        <span className="capitalize">{project.framework}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{project.currentVersion}</span>
                        <span aria-hidden="true">·</span>
                        <StatusText status={project.status} />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction(project.id, () => onToggleFavorite(project))}
                    aria-label={
                      project.isFavorite
                        ? `Remove ${project.name} from favorites`
                        : `Favorite ${project.name}`
                    }
                    className={`rounded-lg p-2 transition-colors ${
                      project.isFavorite
                        ? 'text-[#C96A08] hover:bg-[#FDF2E4]'
                        : 'text-[#5C6474] hover:bg-[#EBE6DA]'
                    }`}
                  >
                    <Star className="h-4 w-4" fill={project.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {project.description && (
                  <p className="mt-3 line-clamp-2 text-sm text-[#5C6474]">{project.description}</p>
                )}

                <div className="mt-3 font-mono text-xs text-[#5C6474] truncate">
                  {project.productionUrl || `${project.slug}.${primaryDomain}`}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EBE6DA] pt-3">
                  {isLiveLocal ? (
                    <button
                      type="button"
                      onClick={() => onOpenLiveUrl(project)}
                      className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <span>Open App</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onLaunchProject(project)}
                      className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      <span>Put Online</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenProject(project)}
                    className="world-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                  >
                    Workspace
                  </button>

                  {project.status === 'online' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(project.id, () => onStopProject(project))}
                      aria-label={`Stop ${project.name}`}
                      className="world-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    >
                      <Square className="h-3 w-3" />
                      <span>Stop</span>
                    </button>
                  ) : project.status === 'stopped' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(project.id, () => onRestartProject(project))}
                      aria-label={`Restart ${project.name}`}
                      className="world-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    >
                      <Play className="h-3 w-3" />
                      <span>Start</span>
                    </button>
                  ) : null}

                  <div className="ml-auto flex items-center gap-0.5">
                    {onDuplicateMetadata && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction(project.id, () => onDuplicateMetadata(project))}
                        aria-label={`Duplicate metadata for ${project.name}`}
                        title="Duplicate metadata (does not clone source files)"
                        className="rounded-lg p-2 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(project.id, () => onArchiveProject(project))}
                      aria-label={
                        project.status === 'archived'
                          ? `Unarchive ${project.name}`
                          : `Archive ${project.name}`
                      }
                      title={project.status === 'archived' ? 'Restore project' : 'Archive project'}
                      className="rounded-lg p-2 text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingDelete(project)}
                      aria-label={`Delete ${project.name}`}
                      title="Delete project"
                      className="rounded-lg p-2 text-[#5C6474] hover:bg-[#C52828]/10 hover:text-[#C52828]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Delete "${pendingDelete?.name}"?`}
        message="This permanently removes the project record, stored source files, and all deployed versions. This action cannot be undone."
        confirmLabel="Delete Project"
        danger
        busy={Boolean(pendingDelete && busyId === pendingDelete.id)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const target = pendingDelete;
          await runAction(target.id, () => onDeleteProject(target));
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

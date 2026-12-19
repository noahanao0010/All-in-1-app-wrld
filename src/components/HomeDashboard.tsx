import {
  Archive,
  ArrowUpRight,
  Bot,
  ExternalLink,
  Globe,
  Hammer,
  Plus,
  Rocket,
  Telescope,
} from 'lucide-react';
import type {
  MonitoringOverview,
  NavSection,
  ProjectRecord,
} from '../lib/types';
import { formatUptime } from '../lib/engine';
import {
  BUILDING_PALETTES,
  HealthText,
  StatusText,
  WORLD_IMAGES,
  WorldImage,
} from './WorldAssets';

export function HomeDashboard({
  displayName,
  projects,
  monitoring,
  domainCount = 0,
  archivedCount = 0,
  onNavigate,
  onOpenProject,
  onLaunchProject,
  onOpenLiveUrl,
}: {
  displayName: string;
  projects: ProjectRecord[];
  monitoring: MonitoringOverview | null;
  domainCount?: number;
  archivedCount?: number;
  onNavigate: (section: NavSection) => void;
  onOpenProject: (project: ProjectRecord) => void;
  onLaunchProject: (project: ProjectRecord) => void;
  onOpenLiveUrl: (project: ProjectRecord) => void;
}) {
  const activeProjects = projects.filter((p) => p.status !== 'archived');
  const onlineCount = activeProjects.filter((p) => p.status === 'online').length;
  const offlineCount = activeProjects.filter(
    (p) => p.status === 'stopped' || p.status === 'draft',
  ).length;
  const failedCount = activeProjects.filter((p) => p.status === 'failed').length;
  const buildingCount = activeProjects.filter((p) => p.status === 'building').length;

  const recentUpdated = [...activeProjects]
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, 5);

  const recentlyOpened = [...activeProjects]
    .filter((p) => Boolean(p.lastOpenedAt))
    .sort((a, b) => ((a.lastOpenedAt || '') < (b.lastOpenedAt || '') ? 1 : -1))
    .slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="world-panel overflow-hidden rounded-2xl">
        <div className="grid items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-center p-6 lg:col-span-6 lg:p-8">
            <p className="text-xs font-semibold text-[#257A4B]">My Digital World</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#1E2430]">
              Welcome back, {displayName}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C6474] max-w-[46ch]">
              {activeProjects.length === 0
                ? 'Your pixel meadow is ready for its first building. Visit the Workshop to create a website, upload a ZIP, or import a GitHub repo.'
                : `You have ${activeProjects.length} active project${activeProjects.length === 1 ? '' : 's'} inside NAO ONE, with ${onlineCount} currently online.`}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('workshop')}
                className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                <span>Add Project</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('launch')}
                className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium"
              >
                <Rocket className="h-4 w-4" />
                <span>Launch Station</span>
              </button>
            </div>
          </div>
          <div className="relative min-h-[200px] lg:col-span-6">
            <WorldImage
              src={WORLD_IMAGES.hero}
              alt="NAO ONE sunlit pixel art island world"
              className="h-full w-full"
            />
          </div>
        </div>
      </section>

      {/* Real Counts Strip */}
      <section aria-label="Project and system summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">Online Apps</div>
          <div className="mt-2 text-3xl font-bold tabular-nums text-[#1E633D]">{onlineCount}</div>
          <div className="mt-1 text-xs text-[#5C6474]">
            {buildingCount > 0 ? `${buildingCount} currently building` : 'Live & reachable'}
          </div>
        </div>
        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">Offline / Draft</div>
          <div className="mt-2 text-3xl font-bold tabular-nums text-[#1E2430]">{offlineCount}</div>
          <div className="mt-1 text-xs text-[#5C6474]">Ready to publish</div>
        </div>
        <div className="world-panel rounded-xl p-5">
          <div className="text-xs font-medium text-[#5C6474]">Failed Deploys</div>
          <div
            className={`mt-2 text-3xl font-bold tabular-nums ${
              failedCount > 0 ? 'text-[#C52828]' : 'text-[#1E2430]'
            }`}
          >
            {failedCount}
          </div>
          <div className="mt-1 text-xs text-[#5C6474]">
            {failedCount > 0 ? 'Needs attention' : 'All clear'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('observatory')}
          className="world-panel rounded-xl p-5 text-left transition-colors hover:bg-[#FAF8F3]"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#5C6474]">
            <span>Server Health</span>
            <Telescope className="h-3.5 w-3.5 text-[#0D8078]" />
          </div>
          <div className="mt-2 text-xl font-bold">
            <HealthText label={monitoring?.healthLabel || 'Unknown'} />
          </div>
          <div className="mt-1 text-xs tabular-nums text-[#5C6474]">
            {monitoring
              ? `CPU ${monitoring.cpuPercent}% · RAM ${monitoring.memoryPercent}% · Up ${formatUptime(monitoring.uptimeSeconds)}`
              : 'Loading live metrics...'}
          </div>
        </button>
      </section>

      {/* Failed Deployment Notification */}
      {failedCount > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C52828]/30 bg-[#C52828]/6 px-5 py-4"
        >
          <div>
            <div className="text-sm font-bold text-[#8E1B1B]">
              {failedCount} project{failedCount === 1 ? '' : 's'} had a failed deployment
            </div>
            <p className="mt-0.5 text-xs text-[#5C6474]">
              Open the project workspace or Launch Station to read the captured log and recover.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('apps')}
            className="world-btn-secondary rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            Review Failed Apps
          </button>
        </div>
      )}

      {/* Pixel Village District */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#1E2430]">Your Village District</h2>
            <p className="text-xs text-[#5C6474]">
              Each building represents an independent project in your workspace.
            </p>
          </div>
          {activeProjects.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D5BD6] hover:underline"
            >
              <span>View all apps</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {activeProjects.length === 0 ? (
          <div className="world-panel grid items-center gap-6 rounded-2xl p-6 md:grid-cols-12">
            <div className="md:col-span-5">
              <WorldImage
                src={WORLD_IMAGES.village}
                alt="Empty cozy pixel village ready for projects"
                className="aspect-4/3 w-full rounded-xl border border-[#DFD8C8]"
              />
            </div>
            <div className="md:col-span-7">
              <h3 className="text-xl font-bold">Plant your first digital building</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5C6474]">
                Start with a ready-made portfolio or mini-game template to see a live hosted URL in seconds, or bring your own ZIP archive or GitHub repository.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('workshop')}
                  className="world-btn-primary rounded-lg px-4 py-2.5 text-sm font-semibold"
                >
                  Open Workshop
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('helper')}
                  className="world-btn-secondary rounded-lg px-4 py-2.5 text-sm font-medium"
                >
                  Ask Helper Bot
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeProjects.slice(0, 6).map((project) => {
              const pal = BUILDING_PALETTES[project.buildingColor] || BUILDING_PALETTES.meadow;
              return (
                <div
                  key={project.id}
                  className="world-panel flex flex-col rounded-xl p-5 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  {/* Pixel Cottage Illustration Header */}
                  <div
                    className="mb-4 flex h-24 items-end justify-between rounded-lg border border-[#DFD8C8] px-4 pb-3"
                    style={{ backgroundColor: pal.wall }}
                  >
                    <svg
                      width="68"
                      height="60"
                      viewBox="0 0 68 60"
                      aria-hidden="true"
                      className="shrink-0"
                    >
                      <polygon points="34,4 4,28 64,28" fill={pal.roof} />
                      <rect x="10" y="28" width="48" height="28" fill="#FFFFFF" stroke={pal.accent} strokeWidth="2" />
                      <rect x="28" y="38" width="12" height="18" fill={pal.roof} />
                      <rect x="16" y="34" width="8" height="8" fill="#93C5FD" stroke={pal.accent} strokeWidth="1.5" />
                      <rect x="44" y="34" width="8" height="8" fill="#93C5FD" stroke={pal.accent} strokeWidth="1.5" />
                    </svg>
                    <StatusText status={project.status} />
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenProject(project)}
                    className="text-left text-base font-bold text-[#1E2430] hover:text-[#1D5BD6] truncate"
                  >
                    {project.name}
                  </button>
                  <p className="mt-1 text-xs text-[#5C6474] truncate">
                    {project.framework} · {project.currentVersion} · {project.category}
                  </p>

                  <div className="mt-4 flex items-center gap-2 pt-3 border-t border-[#EBE6DA]">
                    {project.status === 'online' && project.productionUrl.startsWith('/apps/') ? (
                      <button
                        type="button"
                        onClick={() => onOpenLiveUrl(project)}
                        className="world-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
                      >
                        <span>Open App</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLaunchProject(project)}
                        className="world-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
                      >
                        <Rocket className="h-3.5 w-3.5" />
                        <span>Put Online</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenProject(project)}
                      className="world-btn-secondary rounded-lg px-3 py-2 text-xs font-medium"
                    >
                      Manage
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Explore World Locations Quick-Travel Strip */}
      <section aria-label="Explore World Locations">
        <div className="mb-3">
          <h2 className="text-xl font-bold text-[#1E2430]">World Locations</h2>
          <p className="text-xs text-[#5C6474]">
            Jump straight to any district in your digital playground.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              id: 'workshop' as NavSection,
              title: 'Workshop',
              desc: 'Create from a template, ZIP, or GitHub repo',
              meta: 'Add Project',
              accent: '#C96A08',
              icon: Hammer,
            },
            {
              id: 'launch' as NavSection,
              title: 'Launch Station',
              desc: 'Run safety checks and publish live',
              meta: `${buildingCount > 0 ? `${buildingCount} building` : '8-stage pipeline'}`,
              accent: '#1D5BD6',
              icon: Rocket,
            },
            {
              id: 'domains' as NavSection,
              title: 'Domain Town',
              desc: 'Subdomains, path routes, and Caddy config',
              meta: `${domainCount} route${domainCount === 1 ? '' : 's'}`,
              accent: '#1D5BD6',
              icon: Globe,
            },
            {
              id: 'observatory' as NavSection,
              title: 'Observatory',
              desc: 'Live CPU, memory, uptime, and HTTP probes',
              meta: monitoring?.healthLabel || 'Health check',
              accent: '#0D8078',
              icon: Telescope,
            },
            {
              id: 'archive' as NavSection,
              title: 'Archive House',
              desc: 'Portable ZIP bundles and archived apps',
              meta: `${archivedCount} archived`,
              accent: '#C96A08',
              icon: Archive,
            },
            {
              id: 'helper' as NavSection,
              title: 'Helper Bot',
              desc: 'Plain-English guidance and recovery help',
              meta: 'Ask anytime',
              accent: '#257A4B',
              icon: Bot,
            },
          ].map((loc) => {
            const Icon = loc.icon;
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => onNavigate(loc.id)}
                className="world-panel group flex items-start gap-3.5 rounded-xl p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#FAF8F3]"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#DFD8C8] bg-[#FAF8F3]"
                  style={{ color: loc.accent }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#1E2430] group-hover:text-[#1D5BD6]">
                      {loc.title}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#5C6474] opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                  <p className="mt-0.5 text-xs text-[#5C6474] line-clamp-1">{loc.desc}</p>
                  <div className="mt-1.5 text-[11px] font-semibold tabular-nums" style={{ color: loc.accent }}>
                    {loc.meta}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recently Opened & Updated */}
      {activeProjects.length > 0 && (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="world-panel rounded-xl p-5">
            <h2 className="text-base font-bold">Recently Updated</h2>
            <div className="mt-3 divide-y divide-[#EBE6DA]">
              {recentUpdated.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenProject(p)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[#FAF8F3] -mx-2 px-2 rounded-lg"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1E2430] truncate">{p.name}</div>
                    <div className="text-xs text-[#5C6474] truncate">
                      {p.framework} · {p.currentVersion}
                    </div>
                  </div>
                  <StatusText status={p.status} />
                </button>
              ))}
            </div>
          </div>

          <div className="world-panel rounded-xl p-5">
            <h2 className="text-base font-bold">Recently Opened</h2>
            {recentlyOpened.length === 0 ? (
              <p className="mt-3 text-sm text-[#5C6474]">
                Open any deployed application from your village to see quick shortcuts here.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#EBE6DA]">
                {recentlyOpened.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{p.name}</div>
                      <div className="font-mono text-[11px] text-[#5C6474] truncate">
                        {p.productionUrl || `/apps/${p.slug}/`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenLiveUrl(p)}
                      className="world-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold shrink-0"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

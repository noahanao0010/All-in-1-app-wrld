import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Globe, Search, X } from 'lucide-react';
import type { DomainRouteRecord, NavSection, ProjectRecord } from '../lib/types';

const LOCATIONS: { id: NavSection; title: string; subtitle: string }[] = [
  { id: 'home', title: 'Home Island', subtitle: 'Village overview and live counts' },
  { id: 'apps', title: 'My Apps', subtitle: 'Search, manage, and organize projects' },
  { id: 'workshop', title: 'Project Workshop', subtitle: 'Create or import a project' },
  { id: 'launch', title: 'Launch Station', subtitle: 'Put your app online and watch logs' },
  { id: 'domains', title: 'Domain Town', subtitle: 'Website addresses and DNS guide' },
  { id: 'observatory', title: 'Observatory', subtitle: 'Live server health and probes' },
  { id: 'archive', title: 'Archive House', subtitle: 'Portable backups and archived apps' },
  { id: 'helper', title: 'Helper Bot', subtitle: 'Plain-English AI operations guide' },
  { id: 'settings', title: 'Settings', subtitle: 'Domain defaults, accessibility, and audit trail' },
];

export function GlobalSearchModal({
  open,
  projects,
  domains,
  onClose,
  onNavigate,
  onOpenProject,
}: {
  open: boolean;
  projects: ProjectRecord[];
  domains: DomainRouteRecord[];
  onClose: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenProject: (project: ProjectRecord) => void;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const locHits = LOCATIONS.filter(
      (l) => !q || l.title.toLowerCase().includes(q) || l.subtitle.toLowerCase().includes(q),
    );
    const projHits = projects
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.framework.toLowerCase().includes(q),
      )
      .slice(0, 6);
    const domHits = q
      ? domains.filter((d) => d.hostname.toLowerCase().includes(q)).slice(0, 4)
      : [];
    return { locHits, projHits, domHits };
  }, [query, projects, domains]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#1E2430]/55 px-4 pt-20 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="world-panel w-full max-w-lg overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 border-b border-[#EBE6DA] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#5C6474]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a project, domain, or world location..."
            aria-label="Search workspace"
            className="flex-1 bg-transparent text-sm text-[#1E2430] placeholder:text-[#5C6474]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {results.projHits.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-[11px] font-semibold text-[#5C6474]">Projects</div>
              {results.projHits.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onOpenProject(p);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-[#FAF8F3]"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#1E2430]">{p.name}</div>
                    <div className="text-xs text-[#5C6474]">
                      {p.framework} · {p.currentVersion}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#5C6474]" />
                </button>
              ))}
            </div>
          )}

          {results.domHits.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-[11px] font-semibold text-[#5C6474]">Domains</div>
              {results.domHits.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onNavigate('domains');
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-[#FAF8F3]"
                >
                  <span className="inline-flex items-center gap-2 font-mono text-xs text-[#1E2430]">
                    <Globe className="h-3.5 w-3.5 text-[#1D5BD6]" />
                    {d.hostname}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#5C6474]" />
                </button>
              ))}
            </div>
          )}

          <div>
            <div className="px-2 pb-1 text-[11px] font-semibold text-[#5C6474]">World Locations</div>
            {results.locHits.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  onNavigate(loc.id);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-[#FAF8F3]"
              >
                <div>
                  <div className="text-sm font-medium text-[#1E2430]">{loc.title}</div>
                  <div className="text-xs text-[#5C6474]">{loc.subtitle}</div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#5C6474]" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ContextualHelpModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;
  const terms = [
    ['Add Project (Workshop)', 'Create a website from a template, HTML editor, ZIP archive, or public GitHub link.'],
    ['Put Online (Launch Station)', 'Run safety checks, package your app, update the live route, and verify it responds.'],
    ['Restore Version (Rollback)', 'Switch your live app back to an earlier saved version instantly.'],
    ['Website Address (Domain Town)', 'Manage subdomains like app.nao.one alongside instant local /apps/slug/ paths.'],
    ['Portable Bundle (Archive House)', 'Download a ZIP backup with non-root Dockerfile and Caddyfile for self-hosting.'],
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2430]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Plain-English NAO ONE guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="world-panel w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#1E2430]">Quick Guide</h2>
            <p className="mt-1 text-xs text-[#5C6474]">
              Everyday names for everything inside your digital playground.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="rounded-lg p-1.5 text-[#5C6474] hover:bg-[#EBE6DA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="mt-4 divide-y divide-[#EBE6DA] text-xs">
          {terms.map(([term, desc]) => (
            <div key={term} className="py-3">
              <dt className="font-bold text-[#1E2430]">{term}</dt>
              <dd className="mt-0.5 leading-relaxed text-[#5C6474]">{desc}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex items-center justify-between text-[11px] text-[#5C6474]">
          <span>Tip: Press Cmd/Ctrl + K to search anywhere</span>
          <button
            type="button"
            onClick={onClose}
            className="world-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

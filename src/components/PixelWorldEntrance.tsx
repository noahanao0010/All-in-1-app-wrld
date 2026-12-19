import { useEffect, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Bot,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe,
  Hammer,
  Moon,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sun,
  Telescope,
  X,
} from 'lucide-react';
import { AppWorld3D } from './world3d/AppWorld3D';
import { WORLD_DISTRICTS, type DistrictId } from './world3d/worldData';
import { WORLD_IMAGES, WorldImage } from './WorldAssets';

const DISTRICT_ICONS: Record<Exclude<DistrictId, 'overview'>, typeof Hammer> = {
  plaza: Compass,
  workshop: Hammer,
  launch: Rocket,
  domains: Globe,
  observatory: Telescope,
  archive: Archive,
  helper: Bot,
};

const SHOWCASE_IMAGES: Partial<Record<Exclude<DistrictId, 'overview'>, string>> = {
  workshop: WORLD_IMAGES.workshop,
  launch: WORLD_IMAGES.launch,
  observatory: WORLD_IMAGES.observatory,
  plaza: WORLD_IMAGES.village,
  domains: WORLD_IMAGES.hero,
  archive: WORLD_IMAGES.workshop,
  helper: WORLD_IMAGES.mascot,
};

export function PixelWorldEntrance({
  onSignIn,
  signingIn,
  authError,
  primaryDomain,
  isSignedIn = false,
  onReturnToWorkspace,
}: {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  primaryDomain: string;
  isSignedIn?: boolean;
  onReturnToWorkspace?: () => void;
}) {
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId>('overview');
  const [hoveredDistrict, setHoveredDistrict] = useState<Exclude<DistrictId, 'overview'> | null>(
    null,
  );
  const [lightingMode, setLightingMode] = useState<'day' | 'golden'>('day');
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setDockOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSelectedDistrict('overview');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeDetail =
    selectedDistrict === 'overview'
      ? null
      : WORLD_DISTRICTS.find((d) => d.id === selectedDistrict) || null;
  const hoveredDetail = hoveredDistrict
    ? WORLD_DISTRICTS.find((d) => d.id === hoveredDistrict) || null
    : null;

  function flyToDistrict(id: DistrictId) {
    setSelectedDistrict(id);
    setDockOpen(true);
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#1E2430]">
      {/* Minimal Single-Line Top Bar (solid surface, zero blur over WebGL) */}
      <header className="sticky top-0 z-30 border-b border-[#DFD8C8] bg-[#F4F1EA]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5">
          <a
            href="#world"
            onClick={(e) => {
              e.preventDefault();
              flyToDistrict('overview');
            }}
            className="font-pixel text-base tracking-tight text-[#1E2430] whitespace-nowrap shrink-0"
          >
            NAO ONE
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#5C6474] md:flex">
            <a href="#world" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              3D World
            </a>
            <a href="#districts" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              Districts
            </a>
            <a href="#security" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <a
              href="/api/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0"
            >
              API Docs
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isSignedIn && onReturnToWorkspace ? (
              <button
                type="button"
                onClick={onReturnToWorkspace}
                className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <span>Back to Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <span>{signingIn ? 'Signing in...' : 'Sign In'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Public Full-Bleed Interactive 3D World Stage */}
      <section
        id="world"
        aria-label="Public interactive 3D app world"
        className="relative h-[calc(100vh-64px)] min-h-[540px] max-h-[820px] w-full overflow-hidden border-b border-[#DFD8C8] bg-[#DCEEF8]"
      >
        <AppWorld3D
          selectedDistrict={selectedDistrict}
          lightingMode={lightingMode}
          autoRotate={autoRotate}
          reducedMotion={reducedMotion}
          onSelectDistrict={(id) => {
            setSelectedDistrict(id);
            setDockOpen(true);
          }}
          onHoverDistrict={setHoveredDistrict}
        />

        {/* Minimal Top-Left Identity Badge (zero flank clutter) */}
        <div className="pointer-events-none absolute left-4 top-4 z-10 max-w-sm rounded-xl border border-[#DFD8C8] bg-white/94 px-4 py-3 shadow-sm sm:left-6 sm:top-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-[#257A4B]">
            <span>Public 3D App World</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#5C6474]">{primaryDomain}</span>
          </div>
          <h1 className="mt-1 text-lg font-bold leading-snug text-[#1E2430] sm:text-xl">
            Explore NAO ONE in 3D
          </h1>
          <p className="mt-0.5 text-xs text-[#5C6474]">
            Drag to orbit, scroll to zoom, and click any building. No sign-in required to explore.
          </p>
        </div>

        {/* Auth error banner if sign-in fails */}
        {authError && (
          <div
            role="alert"
            className="absolute left-1/2 top-4 z-20 w-[min(92vw,420px)] -translate-x-1/2 rounded-xl border border-[#C52828]/40 bg-white px-4 py-3 text-xs font-medium text-[#8E1B1B] shadow-sm"
          >
            {authError}
          </div>
        )}

        {/* Collapsible Unified Bottom Control Dock */}
        <div
          className={`absolute bottom-4 left-1/2 z-20 w-[min(96vw,960px)] -translate-x-1/2 transition-transform duration-200 ${
            dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-30px)]'
          }`}
        >
          {/* Dock Toggle Handle */}
          <div className="flex items-center justify-center gap-2 mb-1.5">
            {hoveredDetail && dockOpen && !activeDetail && (
              <div className="rounded-lg border border-[#DFD8C8] bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#1E2430] shadow-xs">
                Click to visit: {hoveredDetail.label}
              </div>
            )}
            <button
              type="button"
              onClick={() => setDockOpen((prev) => !prev)}
              aria-expanded={dockOpen}
              className="inline-flex items-center gap-1 rounded-t-lg rounded-b-md border border-[#DFD8C8] bg-white/96 px-3 py-1 text-[11px] font-semibold text-[#1E2430] shadow-xs hover:bg-[#FAF8F3]"
            >
              {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
            </button>
          </div>

          {/* Focused Building Detail Sheet (sits cleanly above dock bar) */}
          {activeDetail && (
            <div className="mb-2 rounded-2xl border border-[#DFD8C8] bg-white/96 p-4 shadow-md sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold" style={{ color: activeDetail.accent }}>
                    <span>{activeDetail.label}</span>
                    <span aria-hidden="true" className="text-[#5C6474]">·</span>
                    <span className="font-mono text-[11px] text-[#5C6474]">{activeDetail.exampleRoute}</span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#1E2430]">{activeDetail.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C6474] sm:text-sm">
                    {activeDetail.description}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-[#1E2430]">
                    {activeDetail.highlights.map((h) => (
                      <span key={h}>• {h}</span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isSignedIn && onReturnToWorkspace ? (
                    <button
                      type="button"
                      onClick={onReturnToWorkspace}
                      className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
                    >
                      <span>Open Workspace</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSignIn}
                      disabled={signingIn}
                      className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                    >
                      <span>Sign In to Open</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDistrict('overview')}
                    aria-label="Close district view and return to overview"
                    className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] p-2 text-[#5C6474] hover:text-[#1E2430]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Unified Horizontal Control Bar */}
          <div className="rounded-2xl border border-[#DFD8C8] bg-white/95 p-2 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="3D world camera stops"
                className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedDistrict === 'overview'}
                  onClick={() => setSelectedDistrict('overview')}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedDistrict === 'overview'
                      ? 'bg-[#1E2430] text-white'
                      : 'text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]'
                  }`}
                >
                  Overview
                </button>
                {WORLD_DISTRICTS.map((d) => {
                  const Icon = DISTRICT_ICONS[d.id];
                  const active = selectedDistrict === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedDistrict(d.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-[#5C6474] hover:bg-[#EBE6DA] hover:text-[#1E2430]'
                      }`}
                      style={active ? { backgroundColor: d.accent } : undefined}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{d.label === 'Village Plaza' ? 'Plaza' : d.label === 'Domain Town' ? 'Domains' : d.label.replace(' Station', '').replace(' House', '').replace(' Bot', '')}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 shrink-0 border-l border-[#EBE6DA] pl-2">
                <button
                  type="button"
                  onClick={() => setLightingMode((m) => (m === 'day' ? 'golden' : 'day'))}
                  aria-label={`Switch to ${lightingMode === 'day' ? 'golden hour' : 'daylight'} sky`}
                  title={lightingMode === 'day' ? 'Golden Hour sky' : 'Daylight sky'}
                  className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] p-1.5 text-[#1E2430] hover:bg-[#EBE6DA]"
                >
                  {lightingMode === 'day' ? <Sun className="h-3.5 w-3.5 text-[#C96A08]" /> : <Moon className="h-3.5 w-3.5 text-[#1D5BD6]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoRotate((r) => !r)}
                  aria-pressed={autoRotate}
                  aria-label={autoRotate ? 'Pause camera orbit' : 'Resume camera orbit'}
                  title={autoRotate ? 'Pause orbit' : 'Auto-orbit'}
                  className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] p-1.5 text-[#1E2430] hover:bg-[#EBE6DA]"
                >
                  {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDistrict('overview')}
                  aria-label="Reset camera to overview"
                  title="Reset camera"
                  className="rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] p-1.5 text-[#1E2430] hover:bg-[#EBE6DA]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Public All-in-One Districts Guide (below the fold) */}
      <main className="mx-auto max-w-6xl px-6 py-16">
        <section id="districts">
          <div className="flex flex-col justify-between gap-4 border-b border-[#DFD8C8] pb-5 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold text-[#257A4B]">All-in-One App World</p>
              <h2 className="mt-1.5 text-3xl font-bold tracking-tight">
                Every place you need to build, host & manage
              </h2>
              <p className="mt-1.5 max-w-[58ch] text-sm text-[#5C6474]">
                No Docker syntax, terminal scripts, or scattered dashboards. Pick any district below to fly straight to it in the 3D island above.
              </p>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="world-btn-primary inline-flex w-fit items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold shrink-0 disabled:opacity-60"
              >
                <span>Enter My World</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {WORLD_DISTRICTS.filter((d) => d.id !== 'plaza').map((d) => {
              const Icon = DISTRICT_ICONS[d.id];
              const imgSrc = SHOWCASE_IMAGES[d.id] || WORLD_IMAGES.hero;
              return (
                <article key={d.id} className="world-panel flex flex-col overflow-hidden rounded-2xl">
                  <div className="relative h-36 overflow-hidden border-b border-[#DFD8C8] bg-[#EBE6DA]">
                    <WorldImage
                      src={imgSrc}
                      alt={d.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFD8C8] bg-[#FAF8F3]"
                        style={{ color: d.accent }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#1E2430]">{d.label}</h3>
                        <p className="text-[11px] font-mono text-[#5C6474] truncate">
                          {d.exampleRoute}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 flex-1 text-xs leading-relaxed text-[#5C6474]">
                      {d.description}
                    </p>
                    <div className="mt-4 flex items-center gap-2 pt-3 border-t border-[#EBE6DA]">
                      <button
                        type="button"
                        onClick={() => flyToDistrict(d.id)}
                        className="world-btn-secondary inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>Fly to in 3D</span>
                      </button>
                      <button
                        type="button"
                        onClick={isSignedIn && onReturnToWorkspace ? onReturnToWorkspace : onSignIn}
                        className="world-btn-primary rounded-lg px-3 py-2 text-xs font-semibold"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Architecture & Security */}
        <section id="security" className="mt-20 grid gap-6 border-t border-[#DFD8C8] pt-12 md:grid-cols-3">
          <div>
            <Globe className="h-5 w-5 text-[#1D5BD6]" />
            <h3 className="mt-3 text-base font-bold">Real Hosting & Bundles</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C6474]">
              Static websites and templates go live immediately at <span className="font-mono text-xs">/apps/your-app/</span>. Full-stack projects export non-root Docker and Caddy recipes for your server.
            </p>
          </div>
          <div>
            <ShieldCheck className="h-5 w-5 text-[#257A4B]" />
            <h3 className="mt-3 text-base font-bold">Isolated & Encrypted</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C6474]">
              Every project is owner-isolated with strict Firestore rules, path-traversal ZIP checks, SSRF-safe GitHub inspection, and AES-256-GCM secret storage.
            </p>
          </div>
          <div>
            <Telescope className="h-5 w-5 text-[#0D8078]" />
            <h3 className="mt-3 text-base font-bold">Zero Fake Metrics</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C6474]">
              Observatory reports actual CPU, RAM, storage, uptime, and live HTTP probes from the server running NAO ONE right now.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DFD8C8] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#5C6474]">
          <span>NAO ONE — Your Digital Playground</span>
          <span>Public 3D App World · Private owner-isolated workspace</span>
        </div>
      </footer>
    </div>
  );
}

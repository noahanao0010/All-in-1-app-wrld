import { useState } from 'react';
import { ArrowRight, Globe, Hammer, Rocket, ShieldCheck, Telescope } from 'lucide-react';
import { WORLD_IMAGES, WorldImage } from './WorldAssets';

export function PixelWorldEntrance({
  onSignIn,
  signingIn,
  authError,
  primaryDomain,
}: {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  primaryDomain: string;
}) {
  const [activeStop, setActiveStop] = useState<'workshop' | 'launch' | 'observatory'>('workshop');

  const stops = {
    workshop: {
      title: 'Workshop — Add a Project',
      desc: 'Import from GitHub, drop a ZIP archive, or start from a ready-made website template. NAO ONE reads your project files and detects the framework automatically.',
      image: WORLD_IMAGES.workshop,
      icon: Hammer,
    },
    launch: {
      title: 'Launch Station — Put Your App Online',
      desc: 'Follow an 8-step visual launch timeline with real timestamped logs, live health checks, versioned releases, and one-click rollback whenever you need it.',
      image: WORLD_IMAGES.launch,
      icon: Rocket,
    },
    observatory: {
      title: 'Observatory — Check Everything',
      desc: 'Track real server CPU, memory, storage, and live application health from one calm hilltop view—without touching Linux commands or dashboards.',
      image: WORLD_IMAGES.observatory,
      icon: Telescope,
    },
  };

  const current = stops[activeStop];

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#1E2430]">
      {/* Clean 3-zone top bar */}
      <header className="sticky top-0 z-30 border-b border-[#DFD8C8] bg-[#F4F1EA]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <a
            href="#top"
            className="font-pixel text-base tracking-tight text-[#1E2430] whitespace-nowrap shrink-0"
          >
            NAO ONE
          </a>
          <nav className="hidden items-center gap-6 text-sm font-medium text-[#5C6474] md:flex">
            <a href="#world" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              World Map
            </a>
            <a href="#locations" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              Locations
            </a>
            <a href="#security" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <a href="/api/openapi.json" target="_blank" rel="noreferrer" className="hover:text-[#1E2430] transition-colors whitespace-nowrap shrink-0">
              API Docs
            </a>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="world-btn-primary rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      {/* Hero split */}
      <main id="top" className="mx-auto max-w-6xl px-6 py-12 md:py-16">
        <section id="world" className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="text-xs font-semibold tracking-wide text-[#257A4B]">
              Your Digital Playground · {primaryDomain}
            </p>
            <h1 className="mt-3 text-4xl font-bold leading-[1.08] tracking-tight text-[#1E2430] sm:text-5xl">
              One cozy world for every app you build.
            </h1>
            <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-[#5C6474]">
              Bring your websites, tools, APIs, and games into one personal home. Add a project, click Put Online, and share a real working link—no server commands required.
            </p>

            {authError && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-4 py-3 text-sm text-[#8E1B1B]"
              >
                {authError}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="world-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-60"
              >
                <span>{signingIn ? 'Opening Google Sign-In...' : 'Enter My World'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#locations"
                className="world-btn-secondary rounded-lg px-5 py-3 text-sm font-medium"
              >
                Explore Locations
              </a>
            </div>

            <div className="mt-8 flex items-center gap-3 border-t border-[#DFD8C8] pt-5">
              <WorldImage
                src={WORLD_IMAGES.mascot}
                alt="NAO ONE friendly pixel guide mascot"
                className="h-12 w-12 shrink-0 rounded-lg border border-[#DFD8C8] bg-[#F4F1EA]"
              />
              <p className="text-sm text-[#5C6474]">
                Sign in with your Google account to unlock your private workspace, live static hosting, and Helper Bot assistant.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="world-panel overflow-hidden rounded-2xl p-2 h-full">
              <WorldImage
                src={WORLD_IMAGES.hero}
                alt="NAO ONE 16-bit pixel art island village with workshop, launch tower, and observatory"
                className="h-72 w-full rounded-xl sm:h-96 lg:h-full"
              />
            </div>
          </div>
        </section>

        {/* Interactive Locations Showcase */}
        <section id="locations" className="mt-20">
          <div className="flex flex-col justify-between gap-4 border-b border-[#DFD8C8] pb-5 md:flex-row md:items-end">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Three calm stops from idea to live app
              </h2>
              <p className="mt-1.5 text-sm text-[#5C6474]">
                Explore the core places inside your digital playground.
              </p>
            </div>
            <div
              role="tablist"
              aria-label="Platform locations"
              className="inline-flex items-center gap-1 rounded-lg bg-[#EBE6DA] p-1"
            >
              {(
                [
                  { id: 'workshop', label: 'Workshop' },
                  { id: 'launch', label: 'Launch Station' },
                  { id: 'observatory', label: 'Observatory' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeStop === tab.id}
                  onClick={() => setActiveStop(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeStop === tab.id
                      ? 'bg-white text-[#1E2430] shadow-xs'
                      : 'text-[#5C6474] hover:text-[#1E2430]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid items-stretch gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="world-panel overflow-hidden rounded-2xl p-2">
                <WorldImage
                  src={current.image}
                  alt={current.title}
                  className="aspect-video w-full rounded-xl"
                />
              </div>
            </div>
            <div className="flex flex-col justify-center lg:col-span-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBE6DA] text-[#1E2430]">
                <current.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-2xl font-bold text-[#1E2430]">{current.title}</h3>
              <p className="mt-3 text-base leading-relaxed text-[#5C6474]">{current.desc}</p>
              <button
                type="button"
                onClick={onSignIn}
                className="world-btn-secondary mt-6 w-fit rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Open {activeStop === 'workshop' ? 'Workshop' : activeStop === 'launch' ? 'Launch Station' : 'Observatory'}
              </button>
            </div>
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

      <footer className="mt-16 border-t border-[#DFD8C8] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#5C6474]">
          <span>NAO ONE — Your Digital Playground</span>
          <span>Owner-isolated workspace · Built for calm self-hosting</span>
        </div>
      </footer>
    </div>
  );
}

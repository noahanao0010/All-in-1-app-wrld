import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FileArchive,
  GitBranch,
  LayoutTemplate,
  Rocket,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { STARTER_TEMPLATES, generateSlug, isValidSlug } from '../lib/engine';
import type {
  BuildingColor,
  FrameworkDetectionResult,
  ProjectCategory,
  ProjectFramework,
  SourceType,
} from '../lib/types';
import { BUILDING_PALETTES, WORLD_IMAGES, WorldImage } from './WorldAssets';

type WizardMode = 'template' | 'static' | 'zip' | 'github';

export function WorkshopWizard({
  primaryDomain,
  onCreateProject,
}: {
  primaryDomain: string;
  onCreateProject: (
    data: {
      name: string;
      slug: string;
      description: string;
      category: ProjectCategory;
      framework: ProjectFramework;
      sourceType: SourceType;
      sourceReference: string;
      buildCommand: string;
      startCommand: string;
      runtimeVersion: string;
      port: number;
      buildingColor: BuildingColor;
      productionUrl: string;
      devUrl: string;
    },
    autoDeploy: boolean,
  ) => Promise<void>;
}) {
  const [mode, setMode] = useState<WizardMode>('template');
  const [selectedTemplateId, setSelectedTemplateId] = useState(STARTER_TEMPLATES[0].id);

  // Common form state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('website');
  const [buildingColor, setBuildingColor] = useState<BuildingColor>('meadow');

  // Static custom editor
  const [html, setHtml] = useState(
    `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>My New Site</title>\n</head>\n<body style="font-family:system-ui,sans-serif;max-width:700px;margin:72px auto;padding:24px;background:#f4f1ea;color:#1e2430;">\n  <h1>Hello from NAO ONE!</h1>\n  <p>Edit this page anytime and redeploy with one click.</p>\n</body>\n</html>`,
  );
  const [css, setCss] = useState('');

  // GitHub & ZIP inspection state
  const [githubUrl, setGithubUrl] = useState('');
  const [githubBranch, setGithubBranch] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [detection, setDetection] = useState<FrameworkDetectionResult | null>(null);
  const [inspectedFiles, setInspectedFiles] = useState<string[]>([]);
  const [sourceRef, setSourceRef] = useState('');

  // Advanced config
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [framework, setFramework] = useState<ProjectFramework>('static');
  const [buildCommand, setBuildCommand] = useState('Copy & verify static assets');
  const [startCommand, setStartCommand] = useState('Serve via NAO ONE static gateway');
  const [runtimeVersion, setRuntimeVersion] = useState('Static HTML5');
  const [port, setPort] = useState(80);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(generateSlug(value));
    }
  }

  async function handleInspectGitHub() {
    setError(null);
    if (!githubUrl.trim()) {
      setError('Enter a public HTTPS GitHub repository URL first.');
      return;
    }
    setInspecting(true);
    try {
      const res = await api.inspectGitHubRepo(githubUrl, githubBranch || undefined);
      setDetection(res.detection);
      setInspectedFiles(res.files);
      setSourceRef(res.canonicalUrl);
      if (!name) setName(res.name);
      if (!slugTouched) setSlug(res.slug);
      if (!description) setDescription(res.description);
      setFramework(res.detection.framework);
      setBuildCommand(res.detection.buildCommand);
      setStartCommand(res.detection.startCommand);
      setRuntimeVersion(res.detection.runtimeVersion);
      setPort(res.detection.port);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub inspection failed.');
    } finally {
      setInspecting(false);
    }
  }

  async function handleInspectZip(file: File | null) {
    setZipFile(file);
    setError(null);
    if (!file) return;
    setInspecting(true);
    try {
      const res = await api.uploadZipProject(file, slug || undefined);
      setDetection(res.detection);
      setInspectedFiles(res.files);
      setSourceRef(file.name);
      if (!name) {
        const clean = file.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ');
        setName(clean);
      }
      if (!slugTouched) setSlug(res.slug);
      setFramework(res.detection.framework);
      setBuildCommand(res.detection.buildCommand);
      setStartCommand(res.detection.startCommand);
      setRuntimeVersion(res.detection.runtimeVersion);
      setPort(res.detection.port);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not inspect ZIP archive.');
      setZipFile(null);
    } finally {
      setInspecting(false);
    }
  }

  async function handleSubmit(e: FormEvent, autoDeploy: boolean) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const finalSlug = generateSlug(slug || trimmedName);
    if (!trimmedName) {
      setError('Give your project a friendly name.');
      return;
    }
    if (!isValidSlug(finalSlug)) {
      setError('URL slug must contain only lowercase letters, numbers, and hyphens.');
      return;
    }
    if (mode === 'zip' && !zipFile && !detection) {
      setError('Upload and inspect a .zip archive before creating the project.');
      return;
    }
    if (mode === 'github' && !detection) {
      setError('Inspect the GitHub repository first so NAO ONE can detect its framework.');
      return;
    }

    setSubmitting(true);
    try {
      let finalFramework: ProjectFramework = framework;
      let finalSourceRef = sourceRef;

      if (mode === 'template') {
        const tpl = STARTER_TEMPLATES.find((t) => t.id === selectedTemplateId)!;
        const created = await api.createStaticProject({
          slug: finalSlug,
          templateId: tpl.id,
          title: trimmedName,
        });
        finalFramework = created.detection.framework;
        finalSourceRef = `template:${tpl.id}`;
      } else if (mode === 'static') {
        const created = await api.createStaticProject({
          slug: finalSlug,
          title: trimmedName,
          html,
          css,
        });
        finalFramework = created.detection.framework;
        finalSourceRef = 'inline:static-html';
      }

      const isStatic = finalFramework === 'static';
      await onCreateProject(
        {
          name: trimmedName,
          slug: finalSlug,
          description: description.trim(),
          category,
          framework: finalFramework,
          sourceType: mode as SourceType,
          sourceReference: finalSourceRef || mode,
          buildCommand: buildCommand.trim(),
          startCommand: startCommand.trim(),
          runtimeVersion: runtimeVersion.trim() || 'Static HTML5',
          port: Number(port) || (isStatic ? 80 : 3000),
          buildingColor,
          productionUrl: isStatic ? `/apps/${finalSlug}/` : `https://${finalSlug}.${primaryDomain}`,
          devUrl: `/apps/${finalSlug}/`,
        },
        autoDeploy,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setSubmitting(false);
    }
  }

  const modes: { id: WizardMode; title: string; subtitle: string; icon: typeof LayoutTemplate }[] = [
    { id: 'template', title: 'Starter Template', subtitle: 'Ready website in seconds', icon: LayoutTemplate },
    { id: 'static', title: 'New Static Site', subtitle: 'Write HTML & CSS', icon: Code2 },
    { id: 'zip', title: 'Upload ZIP', subtitle: 'Safe archive inspection', icon: FileArchive },
    { id: 'github', title: 'Import GitHub', subtitle: 'Detect from repo URL', icon: GitBranch },
  ];

  return (
    <div className="space-y-6">
      {/* Workshop Banner */}
      <section className="world-panel overflow-hidden rounded-2xl">
        <div className="grid items-stretch md:grid-cols-12">
          <div className="flex flex-col justify-center p-6 md:col-span-7">
            <p className="text-xs font-semibold text-[#C96A08]">Workshop · Create Project</p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Add a new project</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C6474] max-w-[52ch]">
              Choose how you want to bring your app into NAO ONE. We inspect your files safely without running untrusted code on the host.
            </p>
          </div>
          <div className="min-h-[160px] md:col-span-5">
            <WorldImage
              src={WORLD_IMAGES.workshop}
              alt="Cozy pixel art inventor workshop courtyard"
              className="h-full w-full"
            />
          </div>
        </div>
      </section>

      {/* Source Picker */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                setError(null);
                if (m.id === 'template' || m.id === 'static') {
                  setDetection(null);
                  setFramework('static');
                  setBuildCommand('Copy & verify static assets');
                  setStartCommand('Serve via NAO ONE static gateway');
                  setRuntimeVersion('Static HTML5');
                  setPort(80);
                }
              }}
              className={`rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#C96A08] bg-[#FFFFFF] shadow-[0_2px_0_rgba(201,106,8,0.2)]'
                  : 'border-[#DFD8C8] bg-[#FAF8F3] hover:bg-[#FFFFFF]'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'text-[#C96A08]' : 'text-[#5C6474]'}`} />
              <div className="mt-2.5 text-sm font-bold text-[#1E2430]">{m.title}</div>
              <div className="mt-0.5 text-xs text-[#5C6474]">{m.subtitle}</div>
            </button>
          );
        })}
      </div>

      <form onSubmit={(e) => handleSubmit(e, false)} className="grid gap-6 lg:grid-cols-12">
        {/* Source Configuration */}
        <div className="space-y-6 lg:col-span-7">
          <div className="world-panel rounded-xl p-6 space-y-5">
            {mode === 'template' && (
              <div className="space-y-3">
                <h2 className="text-base font-bold">Choose a template</h2>
                <div className="space-y-2.5">
                  {STARTER_TEMPLATES.map((tpl) => {
                    const selected = selectedTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTemplateId(tpl.id);
                          if (!name) handleNameChange(tpl.name);
                          setCategory(tpl.category);
                        }}
                        className={`flex w-full items-start justify-between gap-3 rounded-lg border p-4 text-left transition-colors ${
                          selected
                            ? 'border-[#257A4B] bg-[#E9F4EE]/60'
                            : 'border-[#DFD8C8] bg-[#FAF8F3] hover:bg-white'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold text-[#1E2430]">{tpl.name}</div>
                          <div className="mt-0.5 text-xs text-[#5C6474]">{tpl.description}</div>
                          <div className="mt-1.5 text-[11px] font-medium text-[#257A4B]">
                            Static HTML5 · Deploys live immediately
                          </div>
                        </div>
                        {selected && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#257A4B]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === 'static' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold">Static website files</h2>
                <div>
                  <label htmlFor="ws-html" className="block text-xs font-semibold text-[#1E2430]">
                    index.html
                  </label>
                  <textarea
                    id="ws-html"
                    rows={8}
                    value={html}
                    onChange={(e) => setHtml(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#1E2430] p-3 font-mono text-xs leading-relaxed text-[#F8FAFC] focus:border-[#1D5BD6] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ws-css" className="block text-xs font-semibold text-[#1E2430]">
                    style.css (optional)
                  </label>
                  <textarea
                    id="ws-css"
                    rows={4}
                    value={css}
                    onChange={(e) => setCss(e.target.value)}
                    placeholder="body { font-family: system-ui; }"
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] p-3 font-mono text-xs text-[#1E2430] focus:border-[#1D5BD6] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode === 'zip' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold">Upload project ZIP archive</h2>
                <p className="text-xs text-[#5C6474]">
                  Max 15 MB compressed (25 MB uncompressed, 200 files). Checked automatically for unsafe paths before extraction.
                </p>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C7BEA9] bg-[#FAF8F3] px-6 py-10 text-center hover:border-[#C96A08] hover:bg-white transition-colors">
                  <Upload className="h-7 w-7 text-[#C96A08]" />
                  <span className="mt-3 text-sm font-bold text-[#1E2430]">
                    {inspecting ? 'Inspecting archive...' : zipFile ? zipFile.name : 'Choose a .zip file'}
                  </span>
                  <span className="mt-1 text-xs text-[#5C6474]">
                    Supports HTML/CSS/JS, React, Vite, Next.js, Express, FastAPI & Flask
                  </span>
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    className="sr-only"
                    onChange={(e) => handleInspectZip(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            )}

            {mode === 'github' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold">Import from GitHub</h2>
                <div>
                  <label htmlFor="gh-url" className="block text-xs font-semibold text-[#1E2430]">
                    Public HTTPS Repository URL
                  </label>
                  <input
                    id="gh-url"
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/owner/repository"
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm text-[#1E2430] focus:border-[#1D5BD6] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[160px]">
                    <label htmlFor="gh-branch" className="block text-xs font-semibold text-[#1E2430]">
                      Branch (optional)
                    </label>
                    <input
                      id="gh-branch"
                      type="text"
                      value={githubBranch}
                      onChange={(e) => setGithubBranch(e.target.value)}
                      placeholder="Default branch (e.g. main)"
                      className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm text-[#1E2430] focus:border-[#1D5BD6] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={inspecting}
                    onClick={handleInspectGitHub}
                    className="world-btn-secondary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
                  >
                    {inspecting ? 'Inspecting...' : 'Inspect Repository'}
                  </button>
                </div>
              </div>
            )}

            {detection && (
              <div className="rounded-lg border border-[#257A4B]/30 bg-[#E9F4EE]/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#1A5936]">
                    Detected: {detection.label}
                  </span>
                  <span className="text-xs font-medium text-[#1A5936]">
                    {detection.artifactType === 'live_static' ? 'Live Static Hosting' : 'Isolated Container Bundle'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#1E2430]/80">{detection.plainExplanation}</p>
                {detection.detectedFiles.length > 0 && (
                  <p className="mt-2 font-mono text-[11px] text-[#5C6474]">
                    Files spotted: {detection.detectedFiles.join(', ')}
                  </p>
                )}
                {detection.warnings.map((w, i) => (
                  <p key={i} className="mt-1.5 text-xs text-[#964E04]">
                    Note: {w}
                  </p>
                ))}
                {inspectedFiles.length > 0 && (
                  <p className="mt-2 text-[11px] text-[#5C6474]">
                    {inspectedFiles.length} root file(s) scanned cleanly.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Optional Advanced Settings */}
          <div className="world-panel rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-bold text-[#1E2430] hover:bg-[#FAF8F3]"
            >
              <span>Advanced Settings (optional)</span>
              {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showAdvanced && (
              <div className="grid gap-4 border-t border-[#EBE6DA] p-6 sm:grid-cols-2">
                <div>
                  <label htmlFor="adv-fw" className="block text-xs font-semibold">
                    Framework
                  </label>
                  <select
                    id="adv-fw"
                    value={framework}
                    onChange={(e) => setFramework(e.target.value as ProjectFramework)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                  >
                    {['static', 'react', 'vite', 'nextjs', 'nodejs', 'express', 'fastapi', 'flask', 'custom'].map((fw) => (
                      <option key={fw} value={fw}>{fw}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adv-port" className="block text-xs font-semibold">
                    Application Port
                  </label>
                  <input
                    id="adv-port"
                    type="number"
                    min={80}
                    max={65535}
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="adv-build" className="block text-xs font-semibold">
                    Build Command
                  </label>
                  <input
                    id="adv-build"
                    type="text"
                    value={buildCommand}
                    onChange={(e) => setBuildCommand(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="adv-start" className="block text-xs font-semibold">
                    Start Command
                  </label>
                  <input
                    id="adv-start"
                    type="text"
                    value={startCommand}
                    onChange={(e) => setStartCommand(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Friendly Project Identity */}
        <div className="lg:col-span-5">
          <div className="world-panel sticky top-20 space-y-4 rounded-xl p-6">
            <h2 className="text-base font-bold">Project Details</h2>
            <div>
              <label htmlFor="proj-name" className="block text-xs font-semibold">
                Project Name
              </label>
              <input
                id="proj-name"
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Jivanta Studio"
                className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm focus:border-[#1D5BD6] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-slug" className="block text-xs font-semibold">
                Short Web Address (Slug)
              </label>
              <input
                id="proj-slug"
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="jivanta-studio"
                className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs focus:border-[#1D5BD6] focus:outline-none"
              />
              <p className="mt-1 font-mono text-[11px] text-[#5C6474] truncate">
                {framework === 'static'
                  ? `Live URL: /apps/${generateSlug(slug || name || 'my-app')}/`
                  : `Target domain: ${generateSlug(slug || name || 'my-app')}.${primaryDomain}`}
              </p>
            </div>

            <div>
              <label htmlFor="proj-desc" className="block text-xs font-semibold">
                Description
              </label>
              <textarea
                id="proj-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this app do?"
                className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm focus:border-[#1D5BD6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="proj-cat" className="block text-xs font-semibold">
                  Category
                </label>
                <select
                  id="proj-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                >
                  <option value="website">Website</option>
                  <option value="web-app">Web App</option>
                  <option value="portfolio">Portfolio</option>
                  <option value="tool">Tool</option>
                  <option value="game">Game</option>
                  <option value="api">API</option>
                </select>
              </div>
              <div>
                <label htmlFor="proj-color" className="block text-xs font-semibold">
                  Building Roof
                </label>
                <select
                  id="proj-color"
                  value={buildingColor}
                  onChange={(e) => setBuildingColor(e.target.value as BuildingColor)}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                >
                  {Object.entries(BUILDING_PALETTES).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 px-3 py-2.5 text-xs text-[#8E1B1B]"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting || inspecting}
                onClick={(e) => handleSubmit(e, true)}
                className="world-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
              >
                <Rocket className="h-4 w-4" />
                <span>{submitting ? 'Preparing...' : 'Prepare & Put Online'}</span>
              </button>
              <button
                type="submit"
                disabled={submitting || inspecting}
                className="world-btn-secondary w-full rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
              >
                Save as Draft
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

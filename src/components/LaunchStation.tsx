import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  Loader2,
  Rocket,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { nextPatchVersion } from '../lib/engine';
import {
  DEPLOYMENT_STAGES,
  type ProjectRecord,
  type ServerDeploymentJob,
} from '../lib/types';
import { WORLD_IMAGES, WorldImage } from './WorldAssets';

export function LaunchStation({
  projects,
  initialProjectId,
  onDeploymentStarted,
  onDeploymentFinished,
  onOpenLiveUrl,
  onGoToWorkshop,
}: {
  projects: ProjectRecord[];
  initialProjectId?: string | null;
  onDeploymentStarted: (
    project: ProjectRecord,
    job: ServerDeploymentJob,
  ) => Promise<string>;
  onDeploymentFinished: (
    project: ProjectRecord,
    firestoreDeploymentId: string,
    job: ServerDeploymentJob,
  ) => Promise<void>;
  onOpenLiveUrl: (project: ProjectRecord) => void;
  onGoToWorkshop: () => void;
}) {
  const activeProjects = projects.filter((p) => p.status !== 'archived');
  const [selectedId, setSelectedId] = useState<string>(
    initialProjectId || activeProjects[0]?.id || '',
  );
  const selected = activeProjects.find((p) => p.id === selectedId) || null;

  const [version, setVersion] = useState('v1.0.0');
  const [branchOrRef, setBranchOrRef] = useState('main');
  const [activeJob, setActiveJob] = useState<ServerDeploymentJob | null>(null);
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);
  const fsDepIdRef = useRef<string | null>(null);
  const projectRef = useRef<ProjectRecord | null>(null);

  useEffect(() => {
    if (initialProjectId) setSelectedId(initialProjectId);
  }, [initialProjectId]);

  useEffect(() => {
    if (!selected) return;
    setVersion(
      selected.status === 'online' || selected.currentVersion !== 'v0.1.0'
        ? nextPatchVersion(selected.currentVersion)
        : 'v1.0.0',
    );
  }, [selected?.id, selected?.currentVersion]);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  async function handleStartDeploy() {
    if (!selected) return;
    setError(null);
    setDeploying(true);
    try {
      const { job } = await api.startDeploy(selected.slug, {
        version: version.trim() || 'v1.0.0',
        branchOrRef: branchOrRef.trim() || 'main',
        framework: selected.framework,
        buildCommand: selected.buildCommand,
        startCommand: selected.startCommand,
        port: selected.port,
        projectName: selected.name,
      });
      setActiveJob(job);
      projectRef.current = selected;
      const fsDepId = await onDeploymentStarted(selected, job);
      fsDepIdRef.current = fsDepId;

      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(async () => {
        try {
          const { job: updated } = await api.getDeployJob(job.id);
          setActiveJob(updated);
          if (
            updated.status === 'online' ||
            updated.status === 'failed' ||
            updated.status === 'cancelled'
          ) {
            if (pollRef.current) {
              window.clearInterval(pollRef.current);
              pollRef.current = null;
            }
            setDeploying(false);
            if (projectRef.current && fsDepIdRef.current) {
              await onDeploymentFinished(
                projectRef.current,
                fsDepIdRef.current,
                updated,
              );
            }
          }
        } catch {
          if (pollRef.current) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          setDeploying(false);
        }
      }, 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start deployment.');
      setDeploying(false);
    }
  }

  async function handleCancel() {
    if (!activeJob) return;
    try {
      await api.cancelDeployJob(activeJob.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel deployment.');
    }
  }

  return (
    <div className="space-y-6">
      <section className="world-panel overflow-hidden rounded-2xl">
        <div className="grid items-stretch md:grid-cols-12">
          <div className="flex flex-col justify-center p-6 md:col-span-7">
            <p className="text-xs font-semibold text-[#1D5BD6]">Launch Station · Publish</p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight">Put your app online</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C6474] max-w-[52ch]">
              Watch every step of validation, packaging, and live health checking. If anything fails, your previous working release stays safe.
            </p>
          </div>
          <div className="min-h-[160px] md:col-span-5">
            <WorldImage
              src={WORLD_IMAGES.launch}
              alt="Seaside pixel art rocket launch station"
              className="h-full w-full"
            />
          </div>
        </div>
      </section>

      {activeProjects.length === 0 ? (
        <div className="world-panel rounded-xl px-6 py-14 text-center">
          <h2 className="text-lg font-bold">No projects ready to launch yet</h2>
          <p className="mt-1.5 text-sm text-[#5C6474]">
            Head over to the Workshop first to create a static site, template, or import a project.
          </p>
          <button
            type="button"
            onClick={onGoToWorkshop}
            className="world-btn-primary mt-5 rounded-lg px-4 py-2.5 text-sm font-semibold"
          >
            Go to Workshop
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="lg:col-span-5">
            <div className="world-panel space-y-4 rounded-xl p-6">
              <h2 className="text-base font-bold">Launch Configuration</h2>
              <div>
                <label htmlFor="ls-project" className="block text-xs font-semibold">
                  Select Project
                </label>
                <select
                  id="ls-project"
                  value={selectedId}
                  disabled={deploying}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setActiveJob(null);
                    setError(null);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 text-sm"
                >
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.framework})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ls-ver" className="block text-xs font-semibold">
                    Release Version
                  </label>
                  <input
                    id="ls-ver"
                    type="text"
                    disabled={deploying}
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="ls-ref" className="block text-xs font-semibold">
                    Branch / Source Ref
                  </label>
                  <input
                    id="ls-ref"
                    type="text"
                    disabled={deploying}
                    value={branchOrRef}
                    onChange={(e) => setBranchOrRef(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#DFD8C8] bg-[#FAF8F3] px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              {selected && (
                <div className="rounded-lg bg-[#FAF8F3] p-3.5 text-xs text-[#5C6474] space-y-1 border border-[#EBE6DA]">
                  <div>
                    <strong className="text-[#1E2430]">Mode:</strong>{' '}
                    {selected.framework === 'static'
                      ? 'Live static hosting (/apps/' + selected.slug + '/)'
                      : 'Isolated Docker + Caddy production bundle'}
                  </div>
                  <div>
                    <strong className="text-[#1E2430]">Current Version:</strong>{' '}
                    <span className="font-mono">{selected.currentVersion}</span>
                  </div>
                </div>
              )}

              {error && (
                <div role="alert" className="rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 p-3 text-xs text-[#8E1B1B]">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                {deploying ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="world-btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-[#C52828]"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Cancel Deployment</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartDeploy}
                    disabled={!selected}
                    className="world-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold"
                  >
                    <Rocket className="h-4 w-4" />
                    <span>Put Online</span>
                  </button>
                )}

                {selected && activeJob?.status === 'online' && (
                  <div className="flex flex-wrap gap-2">
                    {activeJob.artifactType === 'live_static' && (
                      <button
                        type="button"
                        onClick={() => onOpenLiveUrl(selected)}
                        className="world-btn-secondary inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#1E633D]"
                      >
                        <span>Open My App</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => api.downloadBundle(selected.slug).catch((e) => setError(e.message))}
                      className="world-btn-secondary inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Docker Bundle</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 8-Stage Timeline + Live Logs */}
          <div className="space-y-6 lg:col-span-7">
            <div className="world-panel rounded-xl p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">Deployment Timeline</h2>
                {activeJob && (
                  <span className="font-mono text-xs text-[#5C6474] tabular-nums">
                    {activeJob.version} · {activeJob.status}
                  </span>
                )}
              </div>

              <ol className="mt-5 space-y-3">
                {DEPLOYMENT_STAGES.map((stage, idx) => {
                  const jobStageIdx = activeJob ? activeJob.stageIndex : -1;
                  const isFailed = activeJob?.status === 'failed' && jobStageIdx === idx;
                  const isDone =
                    activeJob?.status === 'online' || (activeJob && jobStageIdx > idx);
                  const isCurrent =
                    activeJob?.status === 'running' && jobStageIdx === idx;

                  return (
                    <li key={stage.id} className="flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {isFailed ? (
                          <AlertCircle className="h-5 w-5 text-[#C52828]" />
                        ) : isDone ? (
                          <CheckCircle2 className="h-5 w-5 text-[#257A4B]" />
                        ) : isCurrent ? (
                          <Loader2 className="h-5 w-5 animate-spin text-[#1D5BD6]" />
                        ) : (
                          <Circle className="h-5 w-5 text-[#C7BEA9]" />
                        )}
                      </div>
                      <div>
                        <div
                          className={`text-sm font-semibold ${
                            isFailed
                              ? 'text-[#C52828]'
                              : isDone || isCurrent
                              ? 'text-[#1E2430]'
                              : 'text-[#5C6474]'
                          }`}
                        >
                          {stage.label}
                        </div>
                        <div className="text-xs text-[#5C6474]">{stage.description}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {activeJob?.status === 'failed' && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-[#C52828]/30 bg-[#C52828]/8 p-4 text-sm text-[#8E1B1B]"
                >
                  <strong>Launch paused at {activeJob.stage.replace(/_/g, ' ')}:</strong>{' '}
                  {activeJob.errorSummary}
                  <p className="mt-1 text-xs text-[#5C6474]">
                    Your previous working version remains untouched. Fix the issue and click Put Online again.
                  </p>
                </div>
              )}
            </div>

            {/* Real Build Logs */}
            <div className="world-panel rounded-xl p-5">
              <h2 className="text-sm font-bold">Build & Health Logs</h2>
              <div className="mt-3 max-h-60 overflow-y-auto rounded-lg bg-[#1E2430] p-4 font-mono text-xs leading-relaxed text-[#E2E8F0]">
                {!activeJob ? (
                  <span className="text-[#94A3B8]">
                    Select a project and click Put Online to stream real deployment output here.
                  </span>
                ) : (
                  activeJob.logs.map((line, i) => (
                    <div key={i} className="whitespace-pre-wrap">
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { api } from './lib/api';
import { generateSlug } from './lib/engine';
import {
  auth,
  createDeploymentRecord,
  createDomainRoute,
  createProject,
  deleteDomainRoute,
  deleteEnvKeyMetadata,
  deleteProjectDoc,
  ensureUserProfile,
  fetchAuditLogs,
  fetchDeployments,
  fetchDomains,
  fetchEnvKeys,
  fetchProjects,
  markProjectOpened,
  recordAuditLog,
  signInWithGoogle,
  signOutUser,
  testConnection,
  updateDeploymentRecord,
  updateProjectDeployState,
  updateProjectDetails,
  updateUserProfile,
  upsertEnvKeyMetadata,
} from './lib/firebase';
import type {
  AuditLogRecord,
  DeploymentRecord,
  DomainRouteRecord,
  EnvKeyRecord,
  HelperBotProposal,
  MonitoringOverview,
  NavSection,
  ProjectRecord,
  ServerDeploymentJob,
  UserProfileRecord,
} from './lib/types';
import { PixelWorldEntrance } from './components/PixelWorldEntrance';
import { WorldLayout } from './components/WorldLayout';
import { HomeDashboard } from './components/HomeDashboard';
import { AppsManager } from './components/AppsManager';
import { WorkshopWizard } from './components/WorkshopWizard';
import { LaunchStation } from './components/LaunchStation';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { ObservatoryView } from './components/ObservatoryView';
import { HelperBotView } from './components/HelperBotView';
import { SettingsView } from './components/SettingsView';
import { DomainTownView } from './components/DomainTownView';
import { ArchiveHouseView } from './components/ArchiveHouseView';
import { ContextualHelpModal, GlobalSearchModal } from './components/GlobalSearchModal';

class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F1EA] p-6">
          <div className="world-panel max-w-md rounded-xl p-6 text-center">
            <h1 className="text-xl font-bold text-[#1E2430]">Something hiccuped</h1>
            <p className="mt-2 text-sm text-[#5C6474]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="world-btn-primary mt-5 rounded-lg px-4 py-2 text-sm font-semibold"
            >
              Reload NAO ONE
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [domains, setDomains] = useState<DomainRouteRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [monitoring, setMonitoring] = useState<MonitoringOverview | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [launchProjectId, setLaunchProjectId] = useState<string | null>(null);
  const [projectDeployments, setProjectDeployments] = useState<DeploymentRecord[]>([]);
  const [projectEnvKeys, setProjectEnvKeys] = useState<EnvKeyRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [viewingPublicWorld, setViewingPublicWorld] = useState(false);

  const primaryDomain = profile?.primaryDomain || 'nao.one';

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (user) {
          setSearchOpen((prev) => !prev);
        }
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setHelpOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user]);

  async function refreshMonitoring() {
    if (!auth.currentUser) return;
    try {
      const m = await api.getMonitoringOverview();
      setMonitoring(m);
    } catch {
      // Leave previous monitoring state untouched
    }
  }

  async function loadWorkspace(u: User) {
    setLoadingData(true);
    try {
      const [prof, projs, doms, logs] = await Promise.all([
        ensureUserProfile(u),
        fetchProjects(u.uid),
        fetchDomains(u.uid),
        fetchAuditLogs(u.uid),
      ]);
      setProfile(prof);
      setProjects(projs);
      setDomains(doms);
      setAuditLogs(logs);
      await refreshMonitoring();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to load your workspace data.',
      );
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    if (user) {
      void loadWorkspace(user);
    } else {
      setProfile(null);
      setProjects([]);
      setDomains([]);
      setAuditLogs([]);
      setMonitoring(null);
      setSelectedProjectId(null);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const id = window.setInterval(() => {
      void refreshMonitoring();
    }, 15000);
    return () => window.clearInterval(id);
  }, [user]);

  useEffect(() => {
    if (!user || !selectedProjectId) {
      setProjectDeployments([]);
      setProjectEnvKeys([]);
      return;
    }
    void Promise.all([
      fetchDeployments(user.uid, selectedProjectId),
      fetchEnvKeys(user.uid, selectedProjectId),
    ])
      .then(([deps, envs]) => {
        setProjectDeployments(deps);
        setProjectEnvKeys(envs);
      })
      .catch(() => {
        setProjectDeployments([]);
        setProjectEnvKeys([]);
      });
  }, [user, selectedProjectId]);

  async function handleSignIn() {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.',
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await signOutUser();
    setActiveNav('home');
  }

  async function refreshAudit() {
    if (!user) return;
    const logs = await fetchAuditLogs(user.uid);
    setAuditLogs(logs);
  }

  function handleOpenLiveUrl(project: ProjectRecord) {
    if (!project.productionUrl.startsWith('/apps/')) {
      notify(`Container bundle ready for ${project.productionUrl}.`);
      return;
    }
    void markProjectOpened(project.id);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id ? { ...p, lastOpenedAt: new Date().toISOString() } : p,
      ),
    );
    const a = document.createElement('a');
    a.href = project.productionUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F1EA]">
        <div className="font-pixel text-sm text-[#1E2430]">Loading NAO ONE...</div>
      </div>
    );
  }

  if (!user || viewingPublicWorld) {
    return (
      <PixelWorldEntrance
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        primaryDomain={primaryDomain}
        isSignedIn={Boolean(user)}
        onReturnToWorkspace={() => setViewingPublicWorld(false)}
      />
    );
  }

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;
  const breadcrumbMap: Record<NavSection, string> = {
    home: 'Home / My Digital World',
    apps: selectedProject ? `My Apps / ${selectedProject.name}` : 'My Apps / All Projects',
    workshop: 'Workshop / Add Project',
    launch: 'Launch Station / Publish',
    domains: 'Domain Town / Website Addresses',
    observatory: 'Observatory / System Health',
    archive: 'Archive House / Backups & Shelf',
    helper: 'Helper Bot / Operations Guide',
    settings: 'Settings / Preferences',
  };

  return (
    <WorldLayout
      activeNav={activeNav}
      breadcrumb={breadcrumbMap[activeNav]}
      displayName={profile?.displayName || user.displayName || 'Creator'}
      primaryDomain={primaryDomain}
      reducedMotion={Boolean(profile?.reducedMotion)}
      onNavigate={(section) => {
        setSelectedProjectId(null);
        setActiveNav(section);
      }}
      onQuickAdd={() => {
        setSelectedProjectId(null);
        setActiveNav('workshop');
      }}
      onOpenSearch={() => setSearchOpen(true)}
      onOpenHelp={() => setHelpOpen(true)}
      onViewPublicWorld={() => setViewingPublicWorld(true)}
    >
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-40 rounded-lg border border-[#1A5936] bg-[#257A4B] px-4 py-2.5 text-xs font-semibold text-white shadow-md md:bottom-6 md:right-6"
        >
          {toast}
        </div>
      )}

      {loadingData && projects.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="world-panel h-28 animate-pulse rounded-xl bg-[#EBE6DA]/60" />
          ))}
        </div>
      ) : activeNav === 'home' ? (
        <HomeDashboard
          displayName={profile?.displayName || user.displayName || 'Creator'}
          projects={projects}
          monitoring={monitoring}
          domainCount={domains.length}
          archivedCount={projects.filter((p) => p.status === 'archived').length}
          onNavigate={(s) => {
            setSelectedProjectId(null);
            setActiveNav(s);
          }}
          onOpenProject={(p) => {
            setSelectedProjectId(p.id);
            setActiveNav('apps');
          }}
          onLaunchProject={(p) => {
            setLaunchProjectId(p.id);
            setActiveNav('launch');
          }}
          onOpenLiveUrl={handleOpenLiveUrl}
        />
      ) : activeNav === 'apps' && selectedProject ? (
        <ProjectWorkspace
          project={selectedProject}
          primaryDomain={primaryDomain}
          deployments={projectDeployments}
          envKeys={projectEnvKeys}
          domains={domains}
          onBack={() => setSelectedProjectId(null)}
          onLaunch={() => {
            setLaunchProjectId(selectedProject.id);
            setSelectedProjectId(null);
            setActiveNav('launch');
          }}
          onOpenLiveUrl={() => handleOpenLiveUrl(selectedProject)}
          onRollback={async (version) => {
            const res = await api.rollbackProject(selectedProject.slug, version);
            await updateProjectDeployState(selectedProject.id, {
              status: 'online',
              currentVersion: version,
              productionUrl: selectedProject.framework === 'static' ? res.url : selectedProject.productionUrl,
              devUrl: res.url,
            });
            setProjects((prev) =>
              prev.map((p) =>
                p.id === selectedProject.id
                  ? { ...p, status: 'online', currentVersion: version }
                  : p,
              ),
            );
            await recordAuditLog(
              user.uid,
              'deployment.rollback',
              'deployment',
              selectedProject.id,
              `Restored ${selectedProject.name} to ${version}.`,
            );
            await refreshAudit();
          }}
          onSaveEnv={async (key, value) => {
            const saved = await api.saveProjectSecret(selectedProject.slug, key, value);
            await upsertEnvKeyMetadata(user.uid, selectedProject.id, saved.key, saved.maskedValue);
            const nextKeys = await fetchEnvKeys(user.uid, selectedProject.id);
            setProjectEnvKeys(nextKeys);
            await recordAuditLog(
              user.uid,
              'env.saved',
              'env',
              selectedProject.id,
              `Updated encrypted secret ${saved.key} on ${selectedProject.name}.`,
            );
            await refreshAudit();
          }}
          onDeleteEnv={async (envRecord) => {
            await api.deleteProjectSecret(selectedProject.slug, envRecord.key);
            await deleteEnvKeyMetadata(selectedProject.id, envRecord.id);
            setProjectEnvKeys((prev) => prev.filter((k) => k.id !== envRecord.id));
            await recordAuditLog(
              user.uid,
              'env.deleted',
              'env',
              selectedProject.id,
              `Removed secret ${envRecord.key} from ${selectedProject.name}.`,
            );
            await refreshAudit();
          }}
          onAddDomain={async (hostname, mode) => {
            const route = await createDomainRoute(user.uid, {
              projectId: selectedProject.id,
              hostname,
              routeMode: mode,
              verificationStatus: mode === 'path' ? 'local_route' : 'pending_dns',
              tlsStatus: mode === 'path' ? 'not_configured' : 'pending',
            });
            setDomains((prev) => [route, ...prev]);
            await recordAuditLog(
              user.uid,
              'domain.added',
              'domain',
              route.id,
              `Added ${hostname} (${mode}) for ${selectedProject.name}.`,
            );
            await refreshAudit();
          }}
          onDeleteDomain={async (domainId) => {
            await deleteDomainRoute(domainId);
            setDomains((prev) => prev.filter((d) => d.id !== domainId));
          }}
          onUpdateProject={async (patch) => {
            await updateProjectDetails(selectedProject.id, patch);
            setProjects((prev) =>
              prev.map((p) => (p.id === selectedProject.id ? { ...p, ...patch } : p)),
            );
            await recordAuditLog(
              user.uid,
              'project.updated',
              'project',
              selectedProject.id,
              `Updated configuration for ${selectedProject.name}.`,
            );
            await refreshAudit();
          }}
          onDeleteProject={async () => {
            await api.deleteProjectFiles(selectedProject.slug);
            await deleteProjectDoc(selectedProject.id);
            setProjects((prev) => prev.filter((p) => p.id !== selectedProject.id));
            setSelectedProjectId(null);
            await recordAuditLog(
              user.uid,
              'project.deleted',
              'project',
              selectedProject.id,
              `Deleted project ${selectedProject.name}.`,
            );
            await refreshAudit();
            notify(`Deleted "${selectedProject.name}".`);
          }}
        />
      ) : activeNav === 'apps' ? (
        <AppsManager
          projects={projects}
          primaryDomain={primaryDomain}
          onOpenProject={(p) => setSelectedProjectId(p.id)}
          onLaunchProject={(p) => {
            setLaunchProjectId(p.id);
            setActiveNav('launch');
          }}
          onOpenLiveUrl={handleOpenLiveUrl}
          onToggleFavorite={async (p) => {
            const next = !p.isFavorite;
            await updateProjectDetails(p.id, { isFavorite: next });
            setProjects((prev) =>
              prev.map((x) => (x.id === p.id ? { ...x, isFavorite: next } : x)),
            );
          }}
          onStopProject={async (p) => {
            await api.stopProject(p.slug);
            await updateProjectDeployState(p.id, {
              status: 'stopped',
              currentVersion: p.currentVersion,
              productionUrl: p.productionUrl,
              devUrl: p.devUrl,
            });
            setProjects((prev) =>
              prev.map((x) => (x.id === p.id ? { ...x, status: 'stopped' } : x)),
            );
            notify(`Stopped ${p.name}.`);
          }}
          onRestartProject={async (p) => {
            await api.restartProject(p.slug);
            await updateProjectDeployState(p.id, {
              status: 'online',
              currentVersion: p.currentVersion,
              productionUrl: p.productionUrl,
              devUrl: p.devUrl,
            });
            setProjects((prev) =>
              prev.map((x) => (x.id === p.id ? { ...x, status: 'online' } : x)),
            );
            notify(`Started ${p.name}.`);
          }}
          onArchiveProject={async (p) => {
            const nextStatus = p.status === 'archived' ? 'draft' : 'archived';
            await updateProjectDeployState(p.id, {
              status: nextStatus,
              currentVersion: p.currentVersion,
              productionUrl: p.productionUrl,
              devUrl: p.devUrl,
            });
            setProjects((prev) =>
              prev.map((x) => (x.id === p.id ? { ...x, status: nextStatus } : x)),
            );
            notify(nextStatus === 'archived' ? `Archived ${p.name}.` : `Restored ${p.name}.`);
          }}
          onDeleteProject={async (p) => {
            await api.deleteProjectFiles(p.slug);
            await deleteProjectDoc(p.id);
            setProjects((prev) => prev.filter((x) => x.id !== p.id));
            await recordAuditLog(
              user.uid,
              'project.deleted',
              'project',
              p.id,
              `Deleted project ${p.name}.`,
            );
            await refreshAudit();
            notify(`Deleted "${p.name}".`);
          }}
          onDuplicateMetadata={async (p) => {
            const suffix = Math.random().toString(36).slice(2, 5);
            const copySlug = generateSlug(`${p.slug}-copy-${suffix}`);
            const created = await createProject(user.uid, {
              name: `${p.name} (Copy)`,
              slug: copySlug,
              description: p.description,
              category: p.category,
              framework: p.framework,
              runtimeVersion: p.runtimeVersion,
              sourceType: p.sourceType,
              sourceReference: p.sourceReference,
              buildCommand: p.buildCommand,
              startCommand: p.startCommand,
              port: p.port,
              buildingColor: p.buildingColor,
              productionUrl: '',
              devUrl: '',
              status: 'draft',
              currentVersion: 'v0.1.0',
              isFavorite: false,
            });
            setProjects((prev) => [created, ...prev]);
            await recordAuditLog(
              user.uid,
              'project.duplicated_metadata',
              'project',
              created.id,
              `Duplicated metadata from "${p.name}" as draft "${created.name}" (source files not cloned).`,
            );
            await refreshAudit();
            notify(`Duplicated metadata for "${created.name}" as draft (source files not cloned).`);
          }}
          onAddNew={() => setActiveNav('workshop')}
        />
      ) : activeNav === 'workshop' ? (
        <WorkshopWizard
          primaryDomain={primaryDomain}
          onCreateProject={async (data, autoDeploy) => {
            const created = await createProject(user.uid, {
              ...data,
              status: 'draft',
              currentVersion: 'v0.1.0',
              isFavorite: false,
            });
            setProjects((prev) => [created, ...prev]);
            await recordAuditLog(
              user.uid,
              'project.created',
              'project',
              created.id,
              `Created project "${created.name}" (${created.framework}, ${created.sourceType}).`,
            );
            await refreshAudit();
            notify(`Created "${created.name}"!`);
            if (autoDeploy) {
              setLaunchProjectId(created.id);
              setActiveNav('launch');
            } else {
              setSelectedProjectId(created.id);
              setActiveNav('apps');
            }
          }}
        />
      ) : activeNav === 'launch' ? (
        <LaunchStation
          projects={projects}
          initialProjectId={launchProjectId}
          onOpenLiveUrl={handleOpenLiveUrl}
          onGoToWorkshop={() => setActiveNav('workshop')}
          onDeploymentStarted={async (project, job: ServerDeploymentJob) => {
            const depId = await createDeploymentRecord(user.uid, project.id, {
              version: job.version,
              branchOrRef: job.branchOrRef,
              status: 'running',
              stage: job.stage,
              errorSummary: '',
              deploymentUrl: job.deploymentUrl,
              artifactType: job.artifactType,
            });
            await updateProjectDeployState(project.id, {
              status: 'building',
              currentVersion: project.currentVersion,
              productionUrl: project.productionUrl,
              devUrl: project.devUrl,
            });
            setProjects((prev) =>
              prev.map((p) => (p.id === project.id ? { ...p, status: 'building' } : p)),
            );
            return depId;
          }}
          onDeploymentFinished={async (project, fsDepId, job) => {
            await updateDeploymentRecord(project.id, fsDepId, {
              status: job.status,
              stage: job.stage,
              errorSummary: job.errorSummary,
              deploymentUrl: job.deploymentUrl,
              artifactType: job.artifactType,
              completed: true,
            });
            if (job.status === 'online') {
              await updateProjectDeployState(project.id, {
                status: 'online',
                currentVersion: job.version,
                productionUrl: job.deploymentUrl,
                devUrl: `/apps/${project.slug}/`,
              });
              setProjects((prev) =>
                prev.map((p) =>
                  p.id === project.id
                    ? {
                        ...p,
                        status: 'online',
                        currentVersion: job.version,
                        productionUrl: job.deploymentUrl,
                        devUrl: `/apps/${project.slug}/`,
                      }
                    : p,
                ),
              );
              await recordAuditLog(
                user.uid,
                'deployment.online',
                'deployment',
                project.id,
                `Deployed ${project.name} ${job.version} (${job.artifactType}).`,
              );
              notify(`${project.name} ${job.version} is online!`);
            } else {
              const fallbackStatus = job.status === 'failed' ? 'failed' : project.status === 'building' ? 'draft' : project.status;
              await updateProjectDeployState(project.id, {
                status: fallbackStatus,
                currentVersion: project.currentVersion,
                productionUrl: project.productionUrl,
                devUrl: project.devUrl,
              });
              setProjects((prev) =>
                prev.map((p) => (p.id === project.id ? { ...p, status: fallbackStatus } : p)),
              );
            }
            await refreshAudit();
            await refreshMonitoring();
          }}
        />
      ) : activeNav === 'domains' ? (
        <DomainTownView
          projects={projects}
          domains={domains}
          primaryDomain={primaryDomain}
          onAddDomain={async (projectId, hostname, mode) => {
            const target = projects.find((p) => p.id === projectId);
            const route = await createDomainRoute(user.uid, {
              projectId,
              hostname,
              routeMode: mode,
              verificationStatus: mode === 'path' ? 'local_route' : 'pending_dns',
              tlsStatus: mode === 'path' ? 'not_configured' : 'pending',
            });
            setDomains((prev) => [route, ...prev]);
            await recordAuditLog(
              user.uid,
              'domain.added',
              'domain',
              route.id,
              `Added ${hostname} (${mode}) for ${target?.name || projectId}.`,
            );
            await refreshAudit();
            notify(`Registered ${hostname}.`);
          }}
          onDeleteDomain={async (domainId) => {
            const existing = domains.find((d) => d.id === domainId);
            await deleteDomainRoute(domainId);
            setDomains((prev) => prev.filter((d) => d.id !== domainId));
            await recordAuditLog(
              user.uid,
              'domain.deleted',
              'domain',
              domainId,
              `Removed route ${existing?.hostname || domainId}.`,
            );
            await refreshAudit();
            notify('Removed website address.');
          }}
          onOpenProject={(p) => {
            setSelectedProjectId(p.id);
            setActiveNav('apps');
          }}
          onOpenLiveUrl={handleOpenLiveUrl}
        />
      ) : activeNav === 'archive' ? (
        <ArchiveHouseView
          projects={projects}
          onUnarchiveProject={async (p) => {
            await updateProjectDeployState(p.id, {
              status: 'draft',
              currentVersion: p.currentVersion,
              productionUrl: p.productionUrl,
              devUrl: p.devUrl,
            });
            setProjects((prev) =>
              prev.map((x) => (x.id === p.id ? { ...x, status: 'draft' } : x)),
            );
            await recordAuditLog(
              user.uid,
              'project.restored',
              'project',
              p.id,
              `Restored archived project "${p.name}" to active village.`,
            );
            await refreshAudit();
            notify(`Restored "${p.name}" to your village.`);
          }}
          onDeleteProject={async (p) => {
            await api.deleteProjectFiles(p.slug);
            await deleteProjectDoc(p.id);
            setProjects((prev) => prev.filter((x) => x.id !== p.id));
            await recordAuditLog(
              user.uid,
              'project.deleted',
              'project',
              p.id,
              `Permanently deleted archived project "${p.name}".`,
            );
            await refreshAudit();
            notify(`Deleted "${p.name}".`);
          }}
          onOpenProject={(p) => {
            setSelectedProjectId(p.id);
            setActiveNav('apps');
          }}
        />
      ) : activeNav === 'observatory' ? (
        <ObservatoryView
          projects={projects}
          monitoring={monitoring}
          onRefresh={refreshMonitoring}
          onOpenProject={(p) => {
            setSelectedProjectId(p.id);
            setActiveNav('apps');
          }}
        />
      ) : activeNav === 'helper' ? (
        <HelperBotView
          projects={projects}
          monitoring={monitoring}
          onApproveProposal={(project, proposal: HelperBotProposal) => {
            if (proposal.actionType === 'redeploy' && project) {
              setLaunchProjectId(project.id);
              setActiveNav('launch');
            } else if (proposal.actionType === 'update_config' && project) {
              setSelectedProjectId(project.id);
              setActiveNav('apps');
            } else if (proposal.actionType === 'check_health') {
              setActiveNav('observatory');
            }
          }}
        />
      ) : (
        profile && (
          <SettingsView
            profile={profile}
            email={user.email || ''}
            auditLogs={auditLogs}
            onSaveProfile={async (patch) => {
              await updateUserProfile(user.uid, patch);
              setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
              await recordAuditLog(
                user.uid,
                'settings.updated',
                'settings',
                user.uid,
                `Updated workspace settings (domain: ${patch.primaryDomain}).`,
              );
              await refreshAudit();
            }}
            onSignOut={handleSignOut}
          />
        )
      )}

      <GlobalSearchModal
        open={searchOpen}
        projects={projects}
        domains={domains}
        onClose={() => setSearchOpen(false)}
        onNavigate={(section) => {
          setSelectedProjectId(null);
          setActiveNav(section);
        }}
        onOpenProject={(p) => {
          setSelectedProjectId(p.id);
          setActiveNav('apps');
        }}
      />
      <ContextualHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </WorldLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}

export type ProjectCategory =
  | 'website'
  | 'web-app'
  | 'api'
  | 'tool'
  | 'game'
  | 'portfolio';

export type ProjectFramework =
  | 'static'
  | 'react'
  | 'vite'
  | 'nextjs'
  | 'nodejs'
  | 'express'
  | 'fastapi'
  | 'flask'
  | 'custom';

export type SourceType = 'static' | 'template' | 'zip' | 'github';

export type ProjectStatus =
  | 'draft'
  | 'building'
  | 'online'
  | 'stopped'
  | 'failed'
  | 'archived';

export type BuildingColor =
  | 'meadow'
  | 'launch'
  | 'workshop'
  | 'observatory'
  | 'berry'
  | 'slate';

export type DeploymentStatus =
  | 'queued'
  | 'running'
  | 'online'
  | 'failed'
  | 'cancelled'
  | 'superseded';

export type DeploymentStageId =
  | 'project_received'
  | 'checking_files'
  | 'preparing_application'
  | 'building'
  | 'testing'
  | 'launching'
  | 'checking_connection'
  | 'online'
  | 'failed'
  | 'cancelled';

export interface DeploymentStageMeta {
  id: DeploymentStageId;
  label: string;
  description: string;
}

export const DEPLOYMENT_STAGES: DeploymentStageMeta[] = [
  { id: 'project_received', label: 'Project received', description: 'Source files registered by Launch Station.' },
  { id: 'checking_files', label: 'Checking files', description: 'Verifying paths, file types, and manifest integrity.' },
  { id: 'preparing_application', label: 'Preparing application', description: 'Preparing isolated runtime configuration.' },
  { id: 'building', label: 'Building', description: 'Packaging artifacts and build instructions.' },
  { id: 'testing', label: 'Testing', description: 'Running entrypoint and safety validation checks.' },
  { id: 'launching', label: 'Launching', description: 'Activating the versioned release pointer.' },
  { id: 'checking_connection', label: 'Checking connection', description: 'Sending a live HTTP health probe to the app URL.' },
  { id: 'online', label: 'Successfully online', description: 'Release is live and responding to visitors.' },
];

export interface ProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description: string;
  category: ProjectCategory;
  framework: ProjectFramework;
  sourceType: SourceType;
  sourceReference: string;
  status: ProjectStatus;
  currentVersion: string;
  productionUrl: string;
  devUrl: string;
  buildCommand: string;
  startCommand: string;
  runtimeVersion: string;
  port: number;
  isFavorite: boolean;
  buildingColor: BuildingColor;
  lastOpenedAt?: string;
  lastDeployedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeploymentRecord {
  id: string;
  ownerId: string;
  projectId: string;
  version: string;
  branchOrRef: string;
  status: DeploymentStatus;
  stage: DeploymentStageId;
  errorSummary: string;
  deploymentUrl: string;
  artifactType: 'live_static' | 'container_bundle';
  createdAt: string;
  completedAt?: string;
}

export interface EnvKeyRecord {
  id: string;
  ownerId: string;
  projectId: string;
  key: string;
  maskedValue: string;
  createdAt: string;
  updatedAt: string;
}

export interface DomainRouteRecord {
  id: string;
  ownerId: string;
  projectId: string;
  hostname: string;
  routeMode: 'subdomain' | 'path';
  verificationStatus: 'local_route' | 'pending_dns' | 'verified';
  tlsStatus: 'not_configured' | 'pending' | 'active';
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  ownerId: string;
  action: string;
  targetType: 'project' | 'deployment' | 'domain' | 'env' | 'settings' | 'system';
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface UserProfileRecord {
  ownerId: string;
  displayName: string;
  primaryDomain: string;
  reducedMotion: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FrameworkDetectionResult {
  framework: ProjectFramework;
  label: string;
  plainExplanation: string;
  buildCommand: string;
  startCommand: string;
  runtimeVersion: string;
  port: number;
  artifactType: 'live_static' | 'container_bundle';
  hasDockerfile: boolean;
  detectedFiles: string[];
  warnings: string[];
}

export interface MonitoringSample {
  timestamp: string;
  label: string;
  cpuPercent: number;
  memoryPercent: number;
}

export interface MonitoringOverview {
  healthLabel: 'Healthy' | 'Attention Needed' | 'Offline' | 'Unknown';
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  cpuCores: number;
  cpuPercent: number;
  loadAverage: number[];
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  memoryPercent: number;
  diskTotalBytes: number | null;
  diskUsedBytes: number | null;
  diskPercent: number | null;
  uptimeSeconds: number;
  processRssBytes: number;
  liveHostedCount: number;
  activeBuildJobs: number;
  geminiConfigured: boolean;
  history: MonitoringSample[];
}

export interface ServerDeploymentJob {
  id: string;
  slug: string;
  version: string;
  branchOrRef: string;
  status: DeploymentStatus;
  stage: DeploymentStageId;
  stageIndex: number;
  errorSummary: string;
  deploymentUrl: string;
  artifactType: 'live_static' | 'container_bundle';
  logs: string[];
  createdAt: string;
  completedAt?: string;
}

export interface HelperBotProposal {
  title: string;
  actionType: 'update_config' | 'redeploy' | 'check_health' | 'info_only';
  summary: string;
  details: string;
  requiresApproval: boolean;
}

export interface HelperBotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  proposal?: HelperBotProposal | null;
  createdAt: string;
}

export type NavSection =
  | 'home'
  | 'apps'
  | 'workshop'
  | 'launch'
  | 'domains'
  | 'observatory'
  | 'archive'
  | 'helper'
  | 'settings';

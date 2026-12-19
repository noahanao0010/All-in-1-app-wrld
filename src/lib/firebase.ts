import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AuditLogRecord,
  DeploymentRecord,
  DomainRouteRecord,
  EnvKeyRecord,
  ProjectRecord,
  UserProfileRecord,
} from './types';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function toIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

// Profile CRUD
export async function ensureUserProfile(user: User): Promise<UserProfileRecord> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        ownerId: d.ownerId,
        displayName: d.displayName,
        primaryDomain: d.primaryDomain,
        reducedMotion: Boolean(d.reducedMotion),
        createdAt: toIso(d.createdAt),
        updatedAt: toIso(d.updatedAt),
      };
    }
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Creator').slice(0, 80);
    await setDoc(ref, {
      ownerId: user.uid,
      displayName,
      primaryDomain: 'nao.one',
      reducedMotion: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      ownerId: user.uid,
      displayName,
      primaryDomain: 'nao.one',
      reducedMotion: false,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfileRecord, 'displayName' | 'primaryDomain' | 'reducedMotion'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Projects CRUD
export async function fetchProjects(uid: string): Promise<ProjectRecord[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        name: d.name,
        slug: d.slug,
        description: d.description || '',
        category: d.category,
        framework: d.framework,
        sourceType: d.sourceType,
        sourceReference: d.sourceReference || '',
        status: d.status,
        currentVersion: d.currentVersion || 'v0.1.0',
        productionUrl: d.productionUrl || '',
        devUrl: d.devUrl || '',
        buildCommand: d.buildCommand || '',
        startCommand: d.startCommand || '',
        runtimeVersion: d.runtimeVersion || '',
        port: Number(d.port || 80),
        isFavorite: Boolean(d.isFavorite),
        buildingColor: d.buildingColor || 'meadow',
        lastOpenedAt: d.lastOpenedAt ? toIso(d.lastOpenedAt) : undefined,
        lastDeployedAt: d.lastDeployedAt ? toIso(d.lastDeployedAt) : undefined,
        createdAt: toIso(d.createdAt),
        updatedAt: toIso(d.updatedAt),
      };
    }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createProject(
  uid: string,
  data: Omit<ProjectRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'lastOpenedAt' | 'lastDeployedAt'>,
): Promise<ProjectRecord> {
  const id = `proj-${crypto.randomUUID().slice(0, 12)}`;
  const path = `projects/${id}`;
  try {
    await setDoc(doc(db, 'projects', id), {
      ownerId: uid,
      name: data.name.slice(0, 80),
      slug: data.slug.slice(0, 48),
      description: data.description.slice(0, 400),
      category: data.category,
      framework: data.framework,
      sourceType: data.sourceType,
      sourceReference: data.sourceReference.slice(0, 300),
      status: data.status,
      currentVersion: data.currentVersion.slice(0, 40),
      productionUrl: data.productionUrl.slice(0, 240),
      devUrl: data.devUrl.slice(0, 240),
      buildCommand: data.buildCommand.slice(0, 160),
      startCommand: data.startCommand.slice(0, 160),
      runtimeVersion: data.runtimeVersion.slice(0, 40),
      port: Math.round(data.port),
      isFavorite: Boolean(data.isFavorite),
      buildingColor: data.buildingColor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return { id, ownerId: uid, ...data, createdAt: now, updatedAt: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProjectDetails(
  projectId: string,
  patch: Partial<
    Pick<
      ProjectRecord,
      | 'name'
      | 'description'
      | 'category'
      | 'framework'
      | 'sourceReference'
      | 'buildCommand'
      | 'startCommand'
      | 'runtimeVersion'
      | 'port'
      | 'buildingColor'
      | 'isFavorite'
    >
  >,
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectDeployState(
  projectId: string,
  patch: Pick<ProjectRecord, 'status' | 'currentVersion' | 'productionUrl' | 'devUrl'>,
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status: patch.status,
      currentVersion: patch.currentVersion,
      productionUrl: patch.productionUrl,
      devUrl: patch.devUrl,
      lastDeployedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markProjectOpened(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      lastOpenedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectDoc(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Deployments subcollection
export async function fetchDeployments(uid: string, projectId: string): Promise<DeploymentRecord[]> {
  const path = `projects/${projectId}/deployments`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'deployments'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        ownerId: d.ownerId,
        projectId: d.projectId,
        version: d.version,
        branchOrRef: d.branchOrRef || 'main',
        status: d.status,
        stage: d.stage,
        errorSummary: d.errorSummary || '',
        deploymentUrl: d.deploymentUrl || '',
        artifactType: d.artifactType || 'live_static',
        createdAt: toIso(d.createdAt),
        completedAt: d.completedAt ? toIso(d.completedAt) : undefined,
      };
    }).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDeploymentRecord(
  uid: string,
  projectId: string,
  dep: Omit<DeploymentRecord, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'completedAt'>,
): Promise<string> {
  const id = `dep-${crypto.randomUUID().slice(0, 12)}`;
  const path = `projects/${projectId}/deployments/${id}`;
  try {
    await setDoc(doc(db, 'projects', projectId, 'deployments', id), {
      ownerId: uid,
      projectId,
      version: dep.version.slice(0, 40),
      branchOrRef: dep.branchOrRef.slice(0, 100),
      status: dep.status,
      stage: dep.stage.slice(0, 64),
      errorSummary: dep.errorSummary.slice(0, 600),
      deploymentUrl: dep.deploymentUrl.slice(0, 240),
      artifactType: dep.artifactType,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDeploymentRecord(
  projectId: string,
  deploymentId: string,
  patch: Partial<Pick<DeploymentRecord, 'status' | 'stage' | 'errorSummary' | 'deploymentUrl' | 'artifactType'>> & {
    completed?: boolean;
  },
): Promise<void> {
  const path = `projects/${projectId}/deployments/${deploymentId}`;
  try {
    const payload: Record<string, unknown> = {};
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.stage !== undefined) payload.stage = patch.stage;
    if (patch.errorSummary !== undefined) payload.errorSummary = patch.errorSummary.slice(0, 600);
    if (patch.deploymentUrl !== undefined) payload.deploymentUrl = patch.deploymentUrl.slice(0, 240);
    if (patch.artifactType !== undefined) payload.artifactType = patch.artifactType;
    if (patch.completed) payload.completedAt = serverTimestamp();
    await updateDoc(doc(db, 'projects', projectId, 'deployments', deploymentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Env Key Metadata (no plaintext secrets)
export async function fetchEnvKeys(uid: string, projectId: string): Promise<EnvKeyRecord[]> {
  const path = `projects/${projectId}/envKeys`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'envKeys'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        ownerId: d.ownerId,
        projectId: d.projectId,
        key: d.key,
        maskedValue: d.maskedValue,
        createdAt: toIso(d.createdAt),
        updatedAt: toIso(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertEnvKeyMetadata(
  uid: string,
  projectId: string,
  key: string,
  maskedValue: string,
): Promise<void> {
  const id = `env-${key.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
  const path = `projects/${projectId}/envKeys/${id}`;
  try {
    const ref = doc(db, 'projects', projectId, 'envKeys', id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        maskedValue: maskedValue.slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        projectId,
        key,
        maskedValue: maskedValue.slice(0, 32),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEnvKeyMetadata(projectId: string, keyId: string): Promise<void> {
  const path = `projects/${projectId}/envKeys/${keyId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'envKeys', keyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Domains
export async function fetchDomains(uid: string): Promise<DomainRouteRecord[]> {
  const path = 'domains';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        ownerId: d.ownerId,
        projectId: d.projectId,
        hostname: d.hostname,
        routeMode: d.routeMode,
        verificationStatus: d.verificationStatus,
        tlsStatus: d.tlsStatus,
        createdAt: toIso(d.createdAt),
        updatedAt: toIso(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDomainRoute(
  uid: string,
  route: Omit<DomainRouteRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<DomainRouteRecord> {
  const id = `dom-${crypto.randomUUID().slice(0, 12)}`;
  const path = `domains/${id}`;
  try {
    await setDoc(doc(db, 'domains', id), {
      ownerId: uid,
      projectId: route.projectId,
      hostname: route.hostname.toLowerCase().slice(0, 160),
      routeMode: route.routeMode,
      verificationStatus: route.verificationStatus,
      tlsStatus: route.tlsStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return { id, ownerId: uid, ...route, createdAt: now, updatedAt: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDomainRoute(domainId: string): Promise<void> {
  const path = `domains/${domainId}`;
  try {
    await deleteDoc(doc(db, 'domains', domainId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Audit Logs (append-only)
export async function recordAuditLog(
  uid: string,
  action: string,
  targetType: AuditLogRecord['targetType'],
  targetId: string,
  summary: string,
): Promise<void> {
  const id = `log-${crypto.randomUUID().slice(0, 12)}`;
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      ownerId: uid,
      action: action.slice(0, 64),
      targetType,
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Audit log write skipped:', error);
  }
}

export async function fetchAuditLogs(uid: string): Promise<AuditLogRecord[]> {
  const path = 'auditLogs';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        ownerId: d.ownerId,
        action: d.action,
        targetType: d.targetType,
        targetId: d.targetId,
        summary: d.summary,
        createdAt: toIso(d.createdAt),
      };
    }).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

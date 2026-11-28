import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export type RecoveryStatus = 'Pending' | 'Under Review' | 'Resolved' | 'Rejected';
export type SupportTicketStatus = 'Open' | 'In Progress' | 'Closed';

export interface StoredRecoveryRequest {
  id: string;
  requestNumber: string;
  uid: string;
  nickname: string;
  previousLoginMethod: string;
  currentIssue: string;
  accountCreatedDate: string;
  lastLoginDate: string;
  contactEmail: string;
  problemDescription: string;
  status: RecoveryStatus;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSupportTicket {
  id: string;
  ticketNumber: string;
  name: string;
  email: string;
  requestNumber?: string;
  uid?: string;
  topic: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCredential {
  salt: string;
  hash: string;
  createdAt: string;
}

export interface RecoveryStats {
  total: number;
  pending: number;
  underReview: number;
  resolved: number;
  rejected: number;
}

interface DataStore {
  adminCredential: AdminCredential | null;
  recoveryRequests: StoredRecoveryRequest[];
  supportTickets: StoredSupportTicket[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

function initFirestoreFromEnv(): Firestore | null {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && rawPrivateKey) {
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
    const app = getApps().length
      ? getApp()
      : initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
          projectId,
        });
    return getFirestore(app);
  }

  if (projectId && process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
    const app = getApps().length ? getApp() : initializeApp({ projectId });
    return getFirestore(app);
  }

  return null;
}

export const firestoreDb = initFirestoreFromEnv();

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readLocalStore(): DataStore {
  ensureDataDir();
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  if (!fs.existsSync(STORE_FILE)) {
    const empty: DataStore = {
      adminCredential: null,
      recoveryRequests: [],
      supportTickets: [],
    };
    writeLocalStore(empty);
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DataStore>;
    return {
      adminCredential: parsed.adminCredential ?? null,
      recoveryRequests: Array.isArray(parsed.recoveryRequests) ? parsed.recoveryRequests : [],
      supportTickets: Array.isArray(parsed.supportTickets) ? parsed.supportTickets : [],
    };
  } catch {
    return {
      adminCredential: null,
      recoveryRequests: [],
      supportTickets: [],
    };
  }
}

function writeLocalStore(store: DataStore) {
  ensureDataDir();
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  const tempFile = path.resolve(DATA_DIR, `store.${crypto.randomUUID()}.tmp`);
  if (!tempFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp store path');
  }
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempFile, STORE_FILE);
}

export async function checkStorageHealth(): Promise<{
  mode: 'firestore' | 'local';
  connected: boolean;
  latencyMs: number;
  error?: string;
}> {
  const startedAt = Date.now();
  if (firestoreDb) {
    try {
      await firestoreDb.collection('recovery_requests').limit(1).get();
      return {
        mode: 'firestore',
        connected: true,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      return {
        mode: 'firestore',
        connected: false,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Firestore connection error',
      };
    }
  }

  try {
    readLocalStore();
    return {
      mode: 'local',
      connected: true,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      mode: 'local',
      connected: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Local store error',
    };
  }
}

export async function getAdminCredential(): Promise<AdminCredential | null> {
  if (firestoreDb) {
    const snap = await firestoreDb.collection('system_config').doc('admin').get();
    if (!snap.exists) return null;
    const data = snap.data() as Partial<AdminCredential> | undefined;
    if (data?.salt && data?.hash && data?.createdAt) {
      return { salt: data.salt, hash: data.hash, createdAt: data.createdAt };
    }
    return null;
  }
  return readLocalStore().adminCredential;
}

export async function saveAdminCredential(cred: AdminCredential): Promise<void> {
  if (firestoreDb) {
    await firestoreDb.collection('system_config').doc('admin').set(cred);
    return;
  }
  const store = readLocalStore();
  store.adminCredential = cred;
  writeLocalStore(store);
}

export async function findActiveDuplicateByUid(
  uid: string,
): Promise<StoredRecoveryRequest | null> {
  if (firestoreDb) {
    const snap = await firestoreDb
      .collection('recovery_requests')
      .where('uid', '==', uid)
      .limit(10)
      .get();
    if (snap.empty) return null;
    const docs = snap.docs.map((d) => d.data() as StoredRecoveryRequest);
    return (
      docs.find((r) => r.status === 'Pending' || r.status === 'Under Review') ?? null
    );
  }
  const store = readLocalStore();
  return (
    store.recoveryRequests.find(
      (r) => r.uid === uid && (r.status === 'Pending' || r.status === 'Under Review'),
    ) ?? null
  );
}

export async function createRecoveryRequestRecord(
  record: StoredRecoveryRequest,
): Promise<void> {
  if (firestoreDb) {
    await firestoreDb.collection('recovery_requests').doc(record.id).set(record);
    return;
  }
  const store = readLocalStore();
  store.recoveryRequests.unshift(record);
  writeLocalStore(store);
}

export async function findRecoveryRequestById(
  id: string,
): Promise<StoredRecoveryRequest | null> {
  if (firestoreDb) {
    const snap = await firestoreDb.collection('recovery_requests').doc(id).get();
    if (!snap.exists) return null;
    return snap.data() as StoredRecoveryRequest;
  }
  const store = readLocalStore();
  return store.recoveryRequests.find((item) => item.id === id) ?? null;
}

export async function findRecoveryRequestByNumber(
  requestNumber: string,
): Promise<StoredRecoveryRequest | null> {
  if (firestoreDb) {
    const snap = await firestoreDb
      .collection('recovery_requests')
      .where('requestNumber', '==', requestNumber)
      .limit(1)
      .get();
    if (snap.empty) return null;
    return snap.docs[0].data() as StoredRecoveryRequest;
  }
  const store = readLocalStore();
  return store.recoveryRequests.find((item) => item.requestNumber === requestNumber) ?? null;
}

export async function listRecoveryRequests(
  q: string,
  statusFilter: string,
): Promise<StoredRecoveryRequest[]> {
  let items: StoredRecoveryRequest[];
  if (firestoreDb) {
    const snap = await firestoreDb
      .collection('recovery_requests')
      .orderBy('createdAt', 'desc')
      .limit(200)
      .get();
    items = snap.docs.map((d) => d.data() as StoredRecoveryRequest);
  } else {
    items = readLocalStore().recoveryRequests;
  }

  return items.filter((item) => {
    if (statusFilter && statusFilter !== 'All' && item.status !== statusFilter) {
      return false;
    }
    if (q) {
      const matchesUid = item.uid.toLowerCase().includes(q);
      const matchesNum = item.requestNumber.toLowerCase().includes(q);
      const matchesNick = item.nickname.toLowerCase().includes(q);
      return matchesUid || matchesNum || matchesNick;
    }
    return true;
  });
}

export async function listRecoveryRequestsPaginated(
  page: number,
  pageSize: number,
): Promise<{
  items: StoredRecoveryRequest[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const all = await listRecoveryRequests('', 'All');
  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: all.slice(start, start + pageSize),
    total,
    page: safePage,
    totalPages,
  };
}

export async function getRecoveryStats(): Promise<RecoveryStats> {
  const all = await listRecoveryRequests('', 'All');
  let pending = 0;
  let underReview = 0;
  let resolved = 0;
  let rejected = 0;

  for (const item of all) {
    if (item.status === 'Pending') pending += 1;
    else if (item.status === 'Under Review') underReview += 1;
    else if (item.status === 'Resolved') resolved += 1;
    else if (item.status === 'Rejected') rejected += 1;
  }

  return {
    total: all.length,
    pending,
    underReview,
    resolved,
    rejected,
  };
}

export async function updateRecoveryRequestRecord(
  id: string,
  updates: { status?: RecoveryStatus; adminNotes?: string },
): Promise<StoredRecoveryRequest | null> {
  if (firestoreDb) {
    const docRef = firestoreDb.collection('recovery_requests').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return null;
    const existing = snap.data() as StoredRecoveryRequest;
    const updated: StoredRecoveryRequest = {
      ...existing,
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.adminNotes !== undefined ? { adminNotes: updates.adminNotes } : {}),
      updatedAt: new Date().toISOString(),
    };
    await docRef.set(updated);
    return updated;
  }

  const store = readLocalStore();
  const index = store.recoveryRequests.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const updated: StoredRecoveryRequest = {
    ...store.recoveryRequests[index],
    ...(updates.status !== undefined ? { status: updates.status } : {}),
    ...(updates.adminNotes !== undefined ? { adminNotes: updates.adminNotes } : {}),
    updatedAt: new Date().toISOString(),
  };
  store.recoveryRequests[index] = updated;
  writeLocalStore(store);
  return updated;
}

export async function createSupportTicketRecord(ticket: StoredSupportTicket): Promise<void> {
  if (firestoreDb) {
    await firestoreDb.collection('support_tickets').doc(ticket.id).set(ticket);
    return;
  }
  const store = readLocalStore();
  store.supportTickets.unshift(ticket);
  writeLocalStore(store);
}

export async function listSupportTickets(): Promise<StoredSupportTicket[]> {
  if (firestoreDb) {
    const snap = await firestoreDb
      .collection('support_tickets')
      .orderBy('createdAt', 'desc')
      .limit(200)
      .get();
    return snap.docs.map((d) => d.data() as StoredSupportTicket);
  }
  return readLocalStore().supportTickets;
}

export async function updateSupportTicketRecord(
  id: string,
  updates: { status?: SupportTicketStatus; adminReply?: string },
): Promise<StoredSupportTicket | null> {
  if (firestoreDb) {
    const docRef = firestoreDb.collection('support_tickets').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return null;
    const existing = snap.data() as StoredSupportTicket;
    const updated: StoredSupportTicket = {
      ...existing,
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.adminReply !== undefined ? { adminReply: updates.adminReply } : {}),
      updatedAt: new Date().toISOString(),
    };
    await docRef.set(updated);
    return updated;
  }

  const store = readLocalStore();
  const index = store.supportTickets.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const updated: StoredSupportTicket = {
    ...store.supportTickets[index],
    ...(updates.status !== undefined ? { status: updates.status } : {}),
    ...(updates.adminReply !== undefined ? { adminReply: updates.adminReply } : {}),
    updatedAt: new Date().toISOString(),
  };
  store.supportTickets[index] = updated;
  writeLocalStore(store);
  return updated;
}

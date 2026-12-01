import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
  type UserCredential,
} from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const CONSENT_POLICY_VERSION = 'v1' as const;
export type SignInMethod = 'google' | 'email';

export type ApplicationStatus =
  | 'Not applied'
  | 'Pending'
  | 'Online test'
  | 'Interview'
  | 'Waiting for offer'
  | 'Offer received'
  | 'Not gotten'
  | 'No response';

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'Not applied',
  'Pending',
  'Online test',
  'Interview',
  'Waiting for offer',
  'Offer received',
  'Not gotten',
  'No response',
] as const;

export const APPLIED_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'Pending',
  'Online test',
  'Interview',
  'Waiting for offer',
  'Offer received',
  'Not gotten',
  'No response',
] as const;

export const REPLY_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  'Online test',
  'Interview',
  'Waiting for offer',
  'Offer received',
  'Not gotten',
]);

export type JobType = '' | 'Remote' | 'Hybrid' | 'On-site';

export interface StatusHistoryEntry {
  status: ApplicationStatus;
  date: Timestamp;
}

export interface ApplicationRecord {
  id: string;
  userId: string;
  jobDescription: string;
  companyName: string;
  jobTitle: string;
  location: string;
  salary: string;
  yearsOfExperience: string;
  keySkills: string[];
  jobType: JobType;
  applicationLink: string;
  applied: boolean;
  appliedVia: string;
  dateApplied: string;
  deadline: string;
  status: ApplicationStatus;
  contactPerson: string;
  notes: string;
  statusHistory: StatusHistoryEntry[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NewApplicationInput {
  jobDescription: string;
  companyName: string;
  jobTitle: string;
  location: string;
  salary: string;
  yearsOfExperience: string;
  keySkills: string[];
  jobType: JobType;
  applicationLink: string;
  applied: boolean;
  appliedVia: string;
  dateApplied: string;
  deadline: string;
}

export interface UserRecord {
  email: string;
  signInMethod: SignInMethod;
  createdAt: Timestamp | null;
  consentAt: Timestamp | null;
  consentPolicyVersion: typeof CONSENT_POLICY_VERSION;
  lastActiveAt: Timestamp | null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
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
  path: string | null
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

export async function applyAuthPersistence(
  keepSignedIn: boolean
): Promise<void> {
  await setPersistence(
    auth,
    keepSignedIn ? browserLocalPersistence : browserSessionPersistence
  );
}

export async function signInWithGoogle(
  keepSignedIn: boolean
): Promise<UserCredential> {
  await applyAuthPersistence(keepSignedIn);
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(
  email: string,
  password: string,
  keepSignedIn: boolean
): Promise<UserCredential> {
  await applyAuthPersistence(keepSignedIn);
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function createEmailAccount(
  email: string,
  password: string,
  keepSignedIn: boolean
): Promise<UserCredential> {
  await applyAuthPersistence(keepSignedIn);
  return createUserWithEmailAndPassword(auth, email.trim(), password);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  return signOut(auth);
}

export async function deleteUnconsentedUser(user: User): Promise<void> {
  try {
    await deleteUser(user);
  } catch {
    try {
      await signOut(auth);
    } catch {
      // Ignore secondary sign-out failures during cleanup.
    }
  }
}

export async function getUserRecord(uid: string): Promise<UserRecord | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return {
      email: typeof data.email === 'string' ? data.email : '',
      signInMethod: data.signInMethod === 'google' ? 'google' : 'email',
      createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
      consentAt: data.consentAt instanceof Timestamp ? data.consentAt : null,
      consentPolicyVersion: CONSENT_POLICY_VERSION,
      lastActiveAt:
        data.lastActiveAt instanceof Timestamp ? data.lastActiveAt : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserRecordWithConsent(
  user: User,
  signInMethod: SignInMethod
): Promise<UserRecord> {
  const path = `users/${user.uid}`;
  const email = (user.email || '').trim().slice(0, 254);
  try {
    await setDoc(doc(db, 'users', user.uid), {
      email,
      signInMethod,
      createdAt: serverTimestamp(),
      consentAt: serverTimestamp(),
      consentPolicyVersion: CONSENT_POLICY_VERSION,
      lastActiveAt: serverTimestamp(),
    });
    const now = Timestamp.now();
    return {
      email,
      signInMethod,
      createdAt: now,
      consentAt: now,
      consentPolicyVersion: CONSENT_POLICY_VERSION,
      lastActiveAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function touchUserLastActive(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const ALLOWED_STATUS_SET: ReadonlySet<string> = new Set(APPLICATION_STATUSES);
const ALLOWED_JOB_TYPES: ReadonlySet<string> = new Set([
  '',
  'Remote',
  'Hybrid',
  'On-site',
]);

function sanitizeDateString(value: string): string {
  const trimmed = value.trim();
  return DATE_RE.test(trimmed) ? trimmed : '';
}

function parseApplicationDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackUid: string
): ApplicationRecord {
  const rawSkills = Array.isArray(data.keySkills) ? data.keySkills : [];
  const keySkills = rawSkills
    .filter((item): item is string => typeof item === 'string')
    .slice(0, 50);

  const rawJobType = typeof data.jobType === 'string' ? data.jobType : '';
  const jobType: JobType = ALLOWED_JOB_TYPES.has(rawJobType)
    ? (rawJobType as JobType)
    : '';

  const rawStatus = typeof data.status === 'string' ? data.status : 'Pending';
  const status: ApplicationStatus = ALLOWED_STATUS_SET.has(rawStatus)
    ? (rawStatus as ApplicationStatus)
    : 'Pending';

  const rawHistory = Array.isArray(data.statusHistory) ? data.statusHistory : [];
  const statusHistory: StatusHistoryEntry[] = rawHistory
    .filter(
      (entry): entry is { status: string; date: Timestamp } =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as { status?: unknown }).status === 'string' &&
        ALLOWED_STATUS_SET.has((entry as { status: string }).status) &&
        (entry as { date?: unknown }).date instanceof Timestamp
    )
    .map((entry) => ({
      status: entry.status as ApplicationStatus,
      date: entry.date,
    }));

  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : fallbackUid,
    jobDescription:
      typeof data.jobDescription === 'string' ? data.jobDescription : '',
    companyName: typeof data.companyName === 'string' ? data.companyName : '',
    jobTitle: typeof data.jobTitle === 'string' ? data.jobTitle : '',
    location: typeof data.location === 'string' ? data.location : '',
    salary: typeof data.salary === 'string' ? data.salary : '',
    yearsOfExperience:
      typeof data.yearsOfExperience === 'string' ? data.yearsOfExperience : '',
    keySkills,
    jobType,
    applicationLink:
      typeof data.applicationLink === 'string' ? data.applicationLink : '',
    applied: typeof data.applied === 'boolean' ? data.applied : true,
    appliedVia: typeof data.appliedVia === 'string' ? data.appliedVia : '',
    dateApplied: typeof data.dateApplied === 'string' ? data.dateApplied : '',
    deadline: typeof data.deadline === 'string' ? data.deadline : '',
    status,
    contactPerson:
      typeof data.contactPerson === 'string' ? data.contactPerson : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    statusHistory,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

export function subscribeToApplications(
  uid: string,
  onData: (applications: ApplicationRecord[]) => void,
  onError: (error: Error) => void
): () => void {
  const path = `users/${uid}/applications`;
  const q = query(
    collection(db, 'users', uid, 'applications'),
    where('userId', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        parseApplicationDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          uid
        )
      );
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createApplication(
  uid: string,
  input: NewApplicationInput
): Promise<string> {
  const path = `users/${uid}/applications`;
  const status: ApplicationStatus = input.applied ? 'Pending' : 'Not applied';
  const cleanedSkills = input.keySkills
    .map((skill) => skill.trim().slice(0, 100))
    .filter((skill) => skill.length > 0)
    .slice(0, 50);

  const payload = {
    userId: uid,
    jobDescription: input.jobDescription.trim().slice(0, 20000),
    companyName: input.companyName.trim().slice(0, 300),
    jobTitle: input.jobTitle.trim().slice(0, 300),
    location: input.location.trim().slice(0, 300),
    salary: input.salary.trim().slice(0, 300),
    yearsOfExperience: input.yearsOfExperience.trim().slice(0, 300),
    keySkills: cleanedSkills,
    jobType: input.jobType,
    applicationLink: input.applicationLink.trim().slice(0, 300),
    applied: input.applied,
    appliedVia: input.applied ? input.appliedVia.trim().slice(0, 300) : '',
    dateApplied: input.applied ? sanitizeDateString(input.dateApplied) : '',
    deadline: sanitizeDateString(input.deadline),
    status,
    contactPerson: '',
    notes: '',
    statusHistory: [
      {
        status,
        date: Timestamp.now(),
      },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'users', uid, 'applications'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateApplicationStatus(
  uid: string,
  application: ApplicationRecord,
  newStatus: ApplicationStatus,
  todayDateStr: string
): Promise<{ markedAppliedToday: boolean }> {
  const path = `users/${uid}/applications/${application.id}`;
  const docRef = doc(db, 'users', uid, 'applications', application.id);

  const markedAppliedToday =
    !application.applied && newStatus !== 'Not applied';
  const nextApplied = markedAppliedToday ? true : application.applied;
  const nextDateApplied = markedAppliedToday
    ? sanitizeDateString(todayDateStr)
    : application.dateApplied;
  const nextAppliedVia = nextApplied ? application.appliedVia : '';

  const newEntry: StatusHistoryEntry = {
    status: newStatus,
    date: Timestamp.now(),
  };
  const existingHistory = application.statusHistory.filter(
    (entry) =>
      ALLOWED_STATUS_SET.has(entry.status) && entry.date instanceof Timestamp
  );
  const nextHistory = [...existingHistory, newEntry].slice(-100);

  try {
    if (application.createdAt instanceof Timestamp) {
      await setDoc(docRef, {
        userId: application.userId,
        jobDescription: application.jobDescription,
        companyName: application.companyName,
        jobTitle: application.jobTitle,
        location: application.location,
        salary: application.salary,
        yearsOfExperience: application.yearsOfExperience,
        keySkills: application.keySkills,
        jobType: application.jobType,
        applicationLink: application.applicationLink,
        applied: nextApplied,
        appliedVia: nextAppliedVia,
        dateApplied: nextDateApplied,
        deadline: application.deadline,
        status: newStatus,
        contactPerson: application.contactPerson,
        notes: application.notes,
        statusHistory: nextHistory,
        createdAt: application.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        applied: nextApplied,
        appliedVia: nextAppliedVia,
        dateApplied: nextDateApplied,
        status: newStatus,
        statusHistory: nextHistory,
        updatedAt: serverTimestamp(),
      });
    }
    return { markedAppliedToday };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ApplicationDetailsUpdate {
  companyName: string;
  jobTitle: string;
  location: string;
  salary: string;
  yearsOfExperience: string;
  keySkills: string[];
  jobType: JobType;
  applicationLink: string;
  appliedVia: string;
  dateApplied: string;
  deadline: string;
  contactPerson: string;
  notes: string;
}

export function subscribeToApplication(
  uid: string,
  applicationId: string,
  onData: (application: ApplicationRecord | null) => void,
  onError: (error: Error) => void
): () => void {
  const path = `users/${uid}/applications/${applicationId}`;
  const docRef = doc(db, 'users', uid, 'applications', applicationId);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(
        parseApplicationDoc(
          snapshot.id,
          snapshot.data() as Record<string, unknown>,
          uid
        )
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateApplicationDetails(
  uid: string,
  application: ApplicationRecord,
  updates: ApplicationDetailsUpdate
): Promise<void> {
  const path = `users/${uid}/applications/${application.id}`;
  const docRef = doc(db, 'users', uid, 'applications', application.id);

  const companyName = updates.companyName.trim().slice(0, 300);
  const jobTitle = updates.jobTitle.trim().slice(0, 300);
  const location = updates.location.trim().slice(0, 300);
  const salary = updates.salary.trim().slice(0, 300);
  const yearsOfExperience = updates.yearsOfExperience.trim().slice(0, 300);
  const keySkills = updates.keySkills
    .map((skill) => skill.trim().slice(0, 100))
    .filter((skill) => skill.length > 0)
    .slice(0, 50);
  const jobType: JobType = ALLOWED_JOB_TYPES.has(updates.jobType)
    ? updates.jobType
    : '';
  const applicationLink = updates.applicationLink.trim().slice(0, 300);
  const appliedVia = application.applied
    ? updates.appliedVia.trim().slice(0, 300)
    : '';
  const dateApplied = application.applied
    ? sanitizeDateString(updates.dateApplied)
    : '';
  const deadline = sanitizeDateString(updates.deadline);
  const contactPerson = updates.contactPerson.trim().slice(0, 300);
  const notes = updates.notes.slice(0, 5000);

  const validHistory = application.statusHistory.filter(
    (entry) =>
      ALLOWED_STATUS_SET.has(entry.status) && entry.date instanceof Timestamp
  );
  const statusHistory =
    validHistory.length > 0
      ? validHistory.slice(-100)
      : [{ status: application.status, date: Timestamp.now() }];

  try {
    if (application.createdAt instanceof Timestamp) {
      await setDoc(docRef, {
        userId: application.userId,
        jobDescription: application.jobDescription,
        companyName,
        jobTitle,
        location,
        salary,
        yearsOfExperience,
        keySkills,
        jobType,
        applicationLink,
        applied: application.applied,
        appliedVia,
        dateApplied,
        deadline,
        status: application.status,
        contactPerson,
        notes,
        statusHistory,
        createdAt: application.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        companyName,
        jobTitle,
        location,
        salary,
        yearsOfExperience,
        keySkills,
        jobType,
        applicationLink,
        appliedVia,
        dateApplied,
        deadline,
        contactPerson,
        notes,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteApplication(
  uid: string,
  applicationId: string
): Promise<void> {
  const path = `users/${uid}/applications/${applicationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'applications', applicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getAllUserApplications(
  uid: string
): Promise<ApplicationRecord[]> {
  const path = `users/${uid}/applications`;
  try {
    const q = query(
      collection(db, 'users', uid, 'applications'),
      where('userId', '==', uid)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) =>
      parseApplicationDoc(
        docSnap.id,
        docSnap.data() as Record<string, unknown>,
        uid
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reauthenticateWithPassword(
  user: User,
  password: string
): Promise<void> {
  const email = user.email?.trim() || '';
  const credential = EmailAuthProvider.credential(email, password);
  await reauthenticateWithCredential(user, credential);
}

export async function reauthenticateWithGooglePopup(
  user: User
): Promise<void> {
  await reauthenticateWithPopup(user, googleProvider);
}

export async function updateUserDisplayName(
  user: User,
  rawDisplayName: string
): Promise<string> {
  const cleaned = rawDisplayName.trim().slice(0, 40);
  await updateProfile(user, { displayName: cleaned });
  return cleaned;
}

export const MAX_SAVED_LINKS = 200;

export interface SavedLinkRecord {
  id: string;
  userId: string;
  title: string;
  url: string;
  note: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NewSavedLinkInput {
  title: string;
  url: string;
  note: string;
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (trimmed.length < 8 || trimmed.length > 500) {
    return false;
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export function normalizeHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('HTTP://')) {
    return `http://${trimmed.slice(7)}`;
  }
  if (trimmed.startsWith('HTTPS://')) {
    return `https://${trimmed.slice(8)}`;
  }
  return trimmed.replace(/^http:\/\//i, 'http://').replace(/^https:\/\//i, 'https://');
}

function parseSavedLinkDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackUid: string
): SavedLinkRecord {
  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : fallbackUid,
    title: typeof data.title === 'string' ? data.title : '',
    url: typeof data.url === 'string' ? data.url : '',
    note: typeof data.note === 'string' ? data.note : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

export function subscribeToSavedLinks(
  uid: string,
  onData: (links: SavedLinkRecord[]) => void,
  onError: (error: unknown) => void
): () => void {
  const path = `users/${uid}/savedLinks`;
  const colRef = collection(db, 'users', uid, 'savedLinks');

  return onSnapshot(
    colRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        parseSavedLinkDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          uid
        )
      );
      items.sort((a, b) => {
        const aMs = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const bMs = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return bMs - aMs;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function getAllUserSavedLinks(
  uid: string
): Promise<SavedLinkRecord[]> {
  const path = `users/${uid}/savedLinks`;
  try {
    const snapshot = await getDocs(collection(db, 'users', uid, 'savedLinks'));
    const items = snapshot.docs.map((docSnap) =>
      parseSavedLinkDoc(
        docSnap.id,
        docSnap.data() as Record<string, unknown>,
        uid
      )
    );
    items.sort((a, b) => {
      const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
      return bMs - aMs;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSavedLink(
  uid: string,
  input: NewSavedLinkInput
): Promise<string> {
  const path = `users/${uid}/savedLinks`;
  const title = input.title.trim().slice(0, 200);
  const url = normalizeHttpUrl(input.url);
  const note = input.note.trim().slice(0, 1000);

  if (title.length < 1) {
    throw new Error('Title is required.');
  }
  if (!isSafeHttpUrl(url)) {
    throw new Error('Invalid link URL.');
  }

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'savedLinks'), {
      userId: uid,
      title,
      url,
      note,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedLink(
  uid: string,
  existingLink: SavedLinkRecord,
  input: NewSavedLinkInput
): Promise<void> {
  const path = `users/${uid}/savedLinks/${existingLink.id}`;
  const docRef = doc(db, 'users', uid, 'savedLinks', existingLink.id);

  const title = input.title.trim().slice(0, 200);
  const url = normalizeHttpUrl(input.url);
  const note = input.note.trim().slice(0, 1000);

  if (title.length < 1) {
    throw new Error('Title is required.');
  }
  if (!isSafeHttpUrl(url)) {
    throw new Error('Invalid link URL.');
  }

  try {
    if (existingLink.createdAt instanceof Timestamp) {
      await setDoc(docRef, {
        userId: existingLink.userId,
        title,
        url,
        note,
        createdAt: existingLink.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        title,
        url,
        note,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedLink(
  uid: string,
  linkId: string
): Promise<void> {
  const path = `users/${uid}/savedLinks/${linkId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedLinks', linkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitFeedback(
  rating: number,
  message: string
): Promise<void> {
  const path = 'feedback';
  const cleanRating = Math.round(rating);
  if (!Number.isInteger(cleanRating) || cleanRating < 1 || cleanRating > 5) {
    throw new Error('Rating must be between 1 and 5.');
  }
  const cleanMessage = message.trim().slice(0, 2000);

  try {
    // Intentionally stores ONLY rating, message, and createdAt (no email, name, or userId).
    await addDoc(collection(db, 'feedback'), {
      rating: cleanRating,
      message: cleanMessage,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserAccountDataAndAuth(user: User): Promise<void> {
  const uid = user.uid;
  const userDocRef = doc(db, 'users', uid);
  const userPath = `users/${uid}`;
  const savedLinksPath = `users/${uid}/savedLinks`;
  const appsPath = `users/${uid}/applications`;

  // Check whether the user record still exists. If a previous attempt already
  // deleted all subcollections and the user record before failing on Auth delete,
  // skipping directly to deleteUser(user) keeps retrying safe and rule-compliant.
  let userDocExists = false;
  try {
    const userSnap = await getDoc(userDocRef);
    userDocExists = userSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (userDocExists) {
    const batchLimit = 400;

    // (a) Delete every document in users/{userId}/savedLinks first
    try {
      const linksSnapshot = await getDocs(
        collection(db, 'users', uid, 'savedLinks')
      );
      const linkDocs = linksSnapshot.docs;
      for (let i = 0; i < linkDocs.length; i += batchLimit) {
        const batch = writeBatch(db);
        for (const docSnap of linkDocs.slice(i, i + batchLimit)) {
          batch.delete(docSnap.ref);
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, savedLinksPath);
    }

    // (b) Delete every document in users/{userId}/applications
    try {
      const q = query(
        collection(db, 'users', uid, 'applications'),
        where('userId', '==', uid)
      );
      const snapshot = await getDocs(q);
      const docs = snapshot.docs;
      for (let i = 0; i < docs.length; i += batchLimit) {
        const batch = writeBatch(db);
        for (const docSnap of docs.slice(i, i + batchLimit)) {
          batch.delete(docSnap.ref);
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, appsPath);
    }

    // (c) Delete the user record users/{userId}
    try {
      await deleteDoc(userDocRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, userPath);
    }
  }

  // (d) Delete the Firebase Authentication login (never sign out on failure;
  // feedback documents are anonymous and intentionally not deleted).
  await deleteUser(user);
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

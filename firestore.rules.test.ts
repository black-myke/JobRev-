/**
 * Dirty Dozen Security Rule Verification Harness for JobRev.
 * Verifies the 12 adversarial payloads documented in security_spec.md
 * against the exact invariants enforced in firestore.rules.
 */

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const VALID_STAGES = new Set(['Applied', 'Interviewing', 'Offer', 'Archived']);
const SERVER_TIME = 'SERVER_TIMESTAMP';

interface AuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
}

type DocData = Record<string, unknown>;

function isValidId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 128 &&
    ID_PATTERN.test(id)
  );
}

function isValidUserProfile(
  data: DocData,
  userId: string,
  auth: AuthContext
): boolean {
  const keys = Object.keys(data);
  const required = ['uid', 'displayName', 'email', 'createdAt', 'updatedAt'];
  if (!required.every((k) => k in data)) return false;
  if (!keys.every((k) => required.includes(k))) return false;
  return (
    isValidId(data.uid) &&
    data.uid === userId &&
    data.uid === auth.uid &&
    typeof data.displayName === 'string' &&
    data.displayName.length >= 1 &&
    data.displayName.length <= 120 &&
    typeof data.email === 'string' &&
    data.email.length >= 3 &&
    data.email.length <= 254 &&
    data.email === auth.email &&
    typeof data.createdAt === 'string' &&
    typeof data.updatedAt === 'string'
  );
}

function isValidApplication(
  data: DocData,
  userId: string,
  auth: AuthContext
): boolean {
  const keys = Object.keys(data);
  const required = [
    'userId',
    'role',
    'company',
    'stage',
    'createdAt',
    'updatedAt',
  ];
  const allowed = [...required, 'notes'];
  if (!required.every((k) => k in data)) return false;
  if (!keys.every((k) => allowed.includes(k))) return false;
  const notesValid =
    !('notes' in data) ||
    (typeof data.notes === 'string' && data.notes.length <= 4000);
  return (
    isValidId(data.userId) &&
    data.userId === userId &&
    data.userId === auth.uid &&
    typeof data.role === 'string' &&
    data.role.length >= 1 &&
    data.role.length <= 160 &&
    typeof data.company === 'string' &&
    data.company.length >= 1 &&
    data.company.length <= 160 &&
    typeof data.stage === 'string' &&
    data.stage.length >= 1 &&
    data.stage.length <= 20 &&
    VALID_STAGES.has(data.stage) &&
    notesValid &&
    typeof data.createdAt === 'string' &&
    typeof data.updatedAt === 'string'
  );
}

function canGetUser(auth: AuthContext | null, userId: string): boolean {
  return auth !== null && isValidId(userId) && auth.uid === userId;
}

function canListUsers(): boolean {
  return false;
}

function canCreateUser(
  auth: AuthContext | null,
  userId: string,
  data: DocData
): boolean {
  if (!auth || !auth.emailVerified) return false;
  return (
    isValidId(userId) &&
    auth.uid === userId &&
    isValidUserProfile(data, userId, auth) &&
    data.createdAt === SERVER_TIME &&
    data.updatedAt === SERVER_TIME
  );
}

function canCreateApplication(
  auth: AuthContext | null,
  userId: string,
  applicationId: string,
  data: DocData,
  parentExistsAndOwned: boolean
): boolean {
  if (!auth || !auth.emailVerified) return false;
  return (
    isValidId(userId) &&
    isValidId(applicationId) &&
    auth.uid === userId &&
    isValidApplication(data, userId, auth) &&
    data.createdAt === SERVER_TIME &&
    data.updatedAt === SERVER_TIME &&
    parentExistsAndOwned
  );
}

function canUpdateApplication(
  auth: AuthContext | null,
  userId: string,
  applicationId: string,
  existing: DocData,
  incoming: DocData,
  parentExistsAndOwned: boolean
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!isValidId(userId) || !isValidId(applicationId)) return false;
  if (!isValidApplication(incoming, userId, auth)) return false;
  if (auth.uid !== userId || existing.userId !== auth.uid) return false;
  if (incoming.userId !== existing.userId) return false;
  if (incoming.createdAt !== existing.createdAt) return false;
  if (incoming.updatedAt !== SERVER_TIME) return false;
  if (existing.stage === 'Archived') return false;
  const affected = Object.keys({ ...existing, ...incoming }).filter(
    (k) => existing[k] !== incoming[k]
  );
  const allowedAction = affected.every((k) =>
    ['role', 'company', 'stage', 'notes', 'updatedAt'].includes(k)
  );
  return allowedAction && parentExistsAndOwned;
}

export function runDirtyDozenSecurityAudit(): {
  passed: number;
  failed: string[];
} {
  const alice: AuthContext = {
    uid: 'alice',
    email: 'alice@example.com',
    emailVerified: true,
  };
  const bob: AuthContext = {
    uid: 'bob',
    email: 'bob@example.com',
    emailVerified: true,
  };
  const unverifiedAlice: AuthContext = {
    uid: 'alice',
    email: 'alice@example.com',
    emailVerified: false,
  };

  const baseApp: DocData = {
    userId: 'alice',
    role: 'Staff Engineer',
    company: 'Paper & Ink Co',
    stage: 'Applied',
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };

  const cases: Array<{ name: string; allowed: boolean }> = [
    { name: '1. Unauthenticated Read', allowed: canGetUser(null, 'alice') },
    { name: '2. Cross-User PII Read', allowed: canGetUser(bob, 'alice') },
    { name: '3. Users Collection Scrape', allowed: canListUsers() },
    {
      name: '4. Unverified Email Write',
      allowed: canCreateUser(unverifiedAlice, 'alice', {
        uid: 'alice',
        displayName: 'Alice',
        email: 'alice@example.com',
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      }),
    },
    {
      name: '5. Shadow Field Injection',
      allowed: canCreateUser(alice, 'alice', {
        uid: 'alice',
        displayName: 'Alice',
        email: 'alice@example.com',
        isAdmin: true,
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      }),
    },
    {
      name: '6. Email Spoofing on Profile',
      allowed: canCreateUser(alice, 'alice', {
        uid: 'alice',
        displayName: 'Alice',
        email: 'other@example.com',
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      }),
    },
    {
      name: '7. Orphaned Application Create',
      allowed: canCreateApplication(alice, 'alice', 'app1', baseApp, false),
    },
    {
      name: '8. Identity Spoofing on Application',
      allowed: canCreateApplication(
        alice,
        'alice',
        'app1',
        { ...baseApp, userId: 'bob' },
        true
      ),
    },
    {
      name: '9. ID Poisoning',
      allowed: canCreateApplication(
        alice,
        'alice',
        '../evil/path',
        baseApp,
        true
      ),
    },
    {
      name: '10. Oversized String Exhaustion',
      allowed: canCreateApplication(
        alice,
        'alice',
        'app1',
        { ...baseApp, role: 'x'.repeat(161) },
        true
      ),
    },
    {
      name: '11. Value Poisoning & Forged Timestamp',
      allowed: canUpdateApplication(
        alice,
        'alice',
        'app1',
        baseApp,
        { ...baseApp, stage: 'Hired', updatedAt: 'CLIENT_FORGED_TIME' },
        true
      ),
    },
    {
      name: '12. Terminal State Bypass',
      allowed: canUpdateApplication(
        alice,
        'alice',
        'app1',
        { ...baseApp, stage: 'Archived' },
        { ...baseApp, stage: 'Offer', updatedAt: SERVER_TIME },
        true
      ),
    },
  ];

  const failed = cases.filter((c) => c.allowed).map((c) => c.name);
  return { passed: cases.length - failed.length, failed };
}

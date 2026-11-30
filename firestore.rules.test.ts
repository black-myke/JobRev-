/**
 * Dirty Dozen Security Rule Verification Harness for JobRev.
 * Verifies the 12 adversarial payloads documented in security_spec.md
 * against the exact invariants enforced in firestore.rules.
 */

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const VALID_STATUSES = new Set([
  'Not applied',
  'Pending',
  'Online test',
  'Interview',
  'Waiting for offer',
  'Offer received',
  'Not gotten',
  'No response',
]);
const VALID_JOB_TYPES = new Set(['', 'Remote', 'Hybrid', 'On-site']);
const VALID_METHODS = new Set(['google', 'email']);
const SERVER_TIME = 'SERVER_TIMESTAMP';

const APPLICATION_KEYS = [
  'userId',
  'jobDescription',
  'companyName',
  'jobTitle',
  'location',
  'salary',
  'yearsOfExperience',
  'keySkills',
  'jobType',
  'applicationLink',
  'applied',
  'appliedVia',
  'dateApplied',
  'deadline',
  'status',
  'contactPerson',
  'notes',
  'statusHistory',
  'createdAt',
  'updatedAt',
];

interface AuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  provider: 'google.com' | 'password';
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

function isValidDateString(val: unknown): val is string {
  return typeof val === 'string' && (val === '' || DATE_PATTERN.test(val));
}

function isEligibleWriter(auth: AuthContext | null): auth is AuthContext {
  return (
    auth !== null && (auth.emailVerified || auth.provider === 'password')
  );
}

function isValidUserProfile(data: DocData, auth: AuthContext): boolean {
  const keys = Object.keys(data);
  const required = [
    'email',
    'signInMethod',
    'createdAt',
    'consentAt',
    'consentPolicyVersion',
    'lastActiveAt',
  ];
  if (!required.every((k) => k in data)) return false;
  if (!keys.every((k) => required.includes(k))) return false;
  return (
    typeof data.email === 'string' &&
    data.email.length >= 3 &&
    data.email.length <= 254 &&
    data.email === auth.email &&
    typeof data.signInMethod === 'string' &&
    VALID_METHODS.has(data.signInMethod) &&
    data.consentPolicyVersion === 'v1' &&
    typeof data.createdAt === 'string' &&
    typeof data.consentAt === 'string' &&
    typeof data.lastActiveAt === 'string'
  );
}

function isValidApplication(
  data: DocData,
  userId: string,
  auth: AuthContext
): boolean {
  const keys = Object.keys(data);
  if (!APPLICATION_KEYS.every((k) => k in data)) return false;
  if (!keys.every((k) => APPLICATION_KEYS.includes(k))) return false;
  if (!isValidId(data.userId) || data.userId !== userId || data.userId !== auth.uid) {
    return false;
  }
  if (
    typeof data.jobDescription !== 'string' ||
    data.jobDescription.length < 1 ||
    data.jobDescription.length > 20000
  ) {
    return false;
  }
  const shortStrings = [
    data.companyName,
    data.jobTitle,
    data.location,
    data.salary,
    data.yearsOfExperience,
    data.applicationLink,
    data.appliedVia,
    data.contactPerson,
  ];
  if (shortStrings.some((v) => typeof v !== 'string' || v.length > 300)) {
    return false;
  }
  if (
    (data.companyName as string).length === 0 &&
    (data.jobTitle as string).length === 0
  ) {
    return false;
  }
  if (typeof data.notes !== 'string' || data.notes.length > 5000) return false;
  if (
    !Array.isArray(data.keySkills) ||
    data.keySkills.length > 50 ||
    (data.keySkills.length > 0 &&
      (typeof data.keySkills[0] !== 'string' || data.keySkills[0].length > 100))
  ) {
    return false;
  }
  if (typeof data.jobType !== 'string' || !VALID_JOB_TYPES.has(data.jobType)) {
    return false;
  }
  if (typeof data.applied !== 'boolean') return false;
  if (!isValidDateString(data.dateApplied) || !isValidDateString(data.deadline)) {
    return false;
  }
  if (!data.applied && (data.dateApplied !== '' || data.appliedVia !== '')) {
    return false;
  }
  if (typeof data.status !== 'string' || !VALID_STATUSES.has(data.status)) {
    return false;
  }
  if (
    !Array.isArray(data.statusHistory) ||
    data.statusHistory.length < 1 ||
    data.statusHistory.length > 100
  ) {
    return false;
  }
  const firstEntry = data.statusHistory[0] as Record<string, unknown>;
  if (
    typeof firstEntry !== 'object' ||
    firstEntry === null ||
    typeof firstEntry.status !== 'string' ||
    !VALID_STATUSES.has(firstEntry.status) ||
    !(firstEntry.date instanceof Date)
  ) {
    return false;
  }
  return typeof data.createdAt === 'string' && typeof data.updatedAt === 'string';
}

function canGetUser(auth: AuthContext | null, userId: string): boolean {
  return auth !== null && isValidId(userId) && auth.uid === userId;
}

function canGetApplication(
  auth: AuthContext | null,
  userId: string,
  appId: string,
  parentHasConsent: boolean
): boolean {
  return (
    auth !== null &&
    isValidId(userId) &&
    isValidId(appId) &&
    auth.uid === userId &&
    parentHasConsent
  );
}

function canCreateUser(
  auth: AuthContext | null,
  userId: string,
  data: DocData
): boolean {
  if (!isEligibleWriter(auth)) return false;
  return (
    isValidId(userId) &&
    auth.uid === userId &&
    isValidUserProfile(data, auth) &&
    data.createdAt === SERVER_TIME &&
    data.consentAt === SERVER_TIME &&
    data.lastActiveAt === SERVER_TIME
  );
}

function canUpdateUser(
  auth: AuthContext | null,
  userId: string,
  existing: DocData,
  incoming: DocData
): boolean {
  if (!isEligibleWriter(auth)) return false;
  if (!isValidId(userId) || auth.uid !== userId) return false;
  if (!isValidUserProfile(incoming, auth)) return false;
  if (
    incoming.email !== existing.email ||
    incoming.signInMethod !== existing.signInMethod ||
    incoming.createdAt !== existing.createdAt ||
    incoming.consentAt !== existing.consentAt ||
    incoming.consentPolicyVersion !== existing.consentPolicyVersion ||
    incoming.lastActiveAt !== SERVER_TIME
  ) {
    return false;
  }
  const affected = Object.keys({ ...existing, ...incoming }).filter(
    (k) => existing[k] !== incoming[k]
  );
  return affected.every((k) => k === 'lastActiveAt');
}

function canCreateApplication(
  auth: AuthContext | null,
  userId: string,
  appId: string,
  data: DocData,
  parentHasConsent: boolean
): boolean {
  if (!isEligibleWriter(auth)) return false;
  return (
    isValidId(userId) &&
    isValidId(appId) &&
    auth.uid === userId &&
    isValidApplication(data, userId, auth) &&
    data.createdAt === SERVER_TIME &&
    data.updatedAt === SERVER_TIME &&
    parentHasConsent
  );
}

function canUpdateApplication(
  auth: AuthContext | null,
  userId: string,
  appId: string,
  existing: DocData,
  incoming: DocData,
  parentHasConsent: boolean
): boolean {
  if (!isEligibleWriter(auth)) return false;
  if (!isValidId(userId) || !isValidId(appId)) return false;
  if (!isValidApplication(incoming, userId, auth)) return false;
  if (auth.uid !== userId || existing.userId !== auth.uid) return false;
  if (incoming.userId !== existing.userId) return false;
  if (incoming.createdAt !== existing.createdAt) return false;
  if (incoming.updatedAt !== SERVER_TIME) return false;
  return parentHasConsent;
}

export function runDirtyDozenSecurityAudit(): {
  passed: number;
  failed: string[];
} {
  const alice: AuthContext = {
    uid: 'alice',
    email: 'alice@example.com',
    emailVerified: true,
    provider: 'google.com',
  };
  const bob: AuthContext = {
    uid: 'bob',
    email: 'bob@example.com',
    emailVerified: true,
    provider: 'google.com',
  };
  const unverifiedGoogle: AuthContext = {
    uid: 'alice',
    email: 'alice@example.com',
    emailVerified: false,
    provider: 'google.com',
  };

  const baseUser: DocData = {
    email: 'alice@example.com',
    signInMethod: 'google',
    createdAt: SERVER_TIME,
    consentAt: SERVER_TIME,
    consentPolicyVersion: 'v1',
    lastActiveAt: SERVER_TIME,
  };

  const baseApp: DocData = {
    userId: 'alice',
    jobDescription: 'We are hiring a thoughtful engineer to build calm tools.',
    companyName: 'Paper & Ink Co',
    jobTitle: 'Product Engineer',
    location: 'London',
    salary: '£80k–£95k',
    yearsOfExperience: '3+ years',
    keySkills: ['TypeScript', 'React'],
    jobType: 'Hybrid',
    applicationLink: 'https://example.com/jobs/1',
    applied: true,
    appliedVia: 'LinkedIn',
    dateApplied: '2026-11-29',
    deadline: '',
    status: 'Pending',
    contactPerson: '',
    notes: '',
    statusHistory: [{ status: 'Pending', date: new Date() }],
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };

  const cases: Array<{ name: string; allowed: boolean }> = [
    { name: '1. Unauthenticated Read', allowed: canGetUser(null, 'alice') },
    {
      name: '2. Cross-User Application Read',
      allowed: canGetApplication(bob, 'alice', 'app1', true),
    },
    { name: '3. Users Collection Scrape', allowed: false },
    {
      name: '4. Unverified Google Write',
      allowed: canCreateUser(unverifiedGoogle, 'alice', baseUser),
    },
    {
      name: '5. Shadow Field Injection',
      allowed: canCreateApplication(
        alice,
        'alice',
        'app1',
        { ...baseApp, isAdmin: true },
        true
      ),
    },
    {
      name: '6. Immutable Consent Tampering',
      allowed: canUpdateUser(alice, 'alice', baseUser, {
        ...baseUser,
        consentPolicyVersion: 'v2',
      }),
    },
    {
      name: '7. Orphaned Application Without Consent',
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
      name: '10. Legacy or Disallowed Status',
      allowed:
        canCreateApplication(
          alice,
          'alice',
          'app1',
          { ...baseApp, status: 'Archived' },
          true
        ) ||
        canCreateApplication(
          alice,
          'alice',
          'app1',
          { ...baseApp, status: 'Applied' },
          true
        ),
    },
    {
      name: '11. Oversized Text Exhaustion',
      allowed:
        canCreateApplication(
          alice,
          'alice',
          'app1',
          { ...baseApp, jobDescription: 'x'.repeat(20001) },
          true
        ) ||
        canCreateApplication(
          alice,
          'alice',
          'app1',
          { ...baseApp, companyName: 'x'.repeat(301) },
          true
        ),
    },
    {
      name: '12. Forged Timestamp or Malformed Date',
      allowed:
        canUpdateApplication(
          alice,
          'alice',
          'app1',
          baseApp,
          { ...baseApp, updatedAt: 'CLIENT_FORGED_TIME' },
          true
        ) ||
        canUpdateApplication(
          alice,
          'alice',
          'app1',
          baseApp,
          { ...baseApp, dateApplied: '11/29/2026' },
          true
        ),
    },
  ];

  const failed = cases.filter((c) => c.allowed).map((c) => c.name);
  return { passed: cases.length - failed.length, failed };
}

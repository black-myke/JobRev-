import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  createEmailAccount,
  createUserRecordWithConsent,
  deleteUnconsentedUser,
  getUserRecord,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle as firebaseSignInWithGoogle,
  signOutUser,
  touchUserLastActive,
  updateUserDisplayName,
  type UserRecord,
} from '../lib/firebase';

const ONE_HOUR_MS = 60 * 60 * 1000;
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export type AuthStatus =
  | 'loading'
  | 'signed-out'
  | 'needs-consent'
  | 'signed-in';

interface FirebaseContextValue {
  status: AuthStatus;
  user: User | null;
  displayName: string;
  userRecord: UserRecord | null;
  inactivityNotice: boolean;
  clearInactivityNotice: () => void;
  signInWithGoogle: (keepSignedIn: boolean) => Promise<void>;
  logInWithEmail: (
    email: string,
    password: string,
    keepSignedIn: boolean
  ) => Promise<void>;
  createAccountWithEmail: (
    email: string,
    password: string,
    keepSignedIn: boolean
  ) => Promise<void>;
  completeGoogleConsent: () => Promise<void>;
  cancelPendingConsent: () => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  updateDisplayName: (nextName: string) => Promise<string>;
  logOut: () => Promise<void>;
  recordActivity: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(
  undefined
);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState<string>('');
  const [userRecord, setUserRecord] = useState<UserRecord | null>(null);
  const [inactivityNotice, setInactivityNotice] = useState(false);

  // Refs to coordinate explicit auth flows cleanly with onAuthStateChanged
  const explicitFlowRef = useRef<
    'none' | 'email-signup' | 'email-login' | 'google-signin'
  >('none');
  const lastActiveMsRef = useRef<number>(0);
  const updatingActivityRef = useRef<boolean>(false);
  const pendingConsentUserRef = useRef<User | null>(null);

  const clearInactivityNotice = useCallback(() => {
    setInactivityNotice(false);
  }, []);

  const maybeUpdateLastActive = useCallback(
    async (uid: string, storedLastActiveMs: number | null) => {
      const now = Date.now();
      if (
        storedLastActiveMs !== null &&
        now - storedLastActiveMs < ONE_HOUR_MS
      ) {
        lastActiveMsRef.current = storedLastActiveMs;
        return;
      }
      if (updatingActivityRef.current) return;
      updatingActivityRef.current = true;
      try {
        await touchUserLastActive(uid);
        lastActiveMsRef.current = Date.now();
      } catch (err) {
        console.error('Failed to refresh lastActiveAt:', err);
      } finally {
        updatingActivityRef.current = false;
      }
    },
    []
  );

  const hydrateExistingAccount = useCallback(
    async (firebaseUser: User, record: UserRecord): Promise<boolean> => {
      const lastActiveMs = record.lastActiveAt
        ? record.lastActiveAt.toMillis()
        : null;

      if (lastActiveMs !== null && Date.now() - lastActiveMs > FOURTEEN_DAYS_MS) {
        await signOutUser();
        setUser(null);
        setDisplayName('');
        setUserRecord(null);
        setInactivityNotice(true);
        setStatus('signed-out');
        return false;
      }

      setUser(firebaseUser);
      setDisplayName(firebaseUser.displayName ?? '');
      setUserRecord(record);
      setInactivityNotice(false);
      setStatus('signed-in');
      lastActiveMsRef.current = lastActiveMs ?? Date.now();
      void maybeUpdateLastActive(firebaseUser.uid, lastActiveMs);
      return true;
    },
    [maybeUpdateLastActive]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        pendingConsentUserRef.current = null;
        lastActiveMsRef.current = 0;
        setUser(null);
        setDisplayName('');
        setUserRecord(null);
        setStatus('signed-out');
        return;
      }

      // Let active explicit sign-in/sign-up handlers complete their own
      // Firestore check/write so there are no race conditions or flickers.
      if (explicitFlowRef.current !== 'none') {
        return;
      }

      try {
        const record = await getUserRecord(nextUser.uid);

        if (record) {
          pendingConsentUserRef.current = null;
          await hydrateExistingAccount(nextUser, record);
          return;
        }

        // Initial boot found a signed-in account with no consent record
        // (e.g., user abandoned the "One last step" screen). Clean it up.
        pendingConsentUserRef.current = null;
        await deleteUnconsentedUser(nextUser);
        setUser(null);
        setDisplayName('');
        setUserRecord(null);
        setStatus('signed-out');
      } catch (err) {
        console.error('Failed to verify user account record:', err);
        setStatus('signed-out');
      }
    });

    return unsubscribe;
  }, [hydrateExistingAccount]);

  // If the user closes or navigates away from the page while on "One last step"
  // without consenting, clean up the newly created Google login so nothing is kept.
  useEffect(() => {
    if (status !== 'needs-consent') return;

    const handleAbandon = () => {
      const pendingUser = pendingConsentUserRef.current;
      if (pendingUser) {
        void deleteUnconsentedUser(pendingUser);
      }
    };

    window.addEventListener('pagehide', handleAbandon);
    return () => {
      window.removeEventListener('pagehide', handleAbandon);
    };
  }, [status]);

  // Activity tracking: record lastActiveAt at most once per hour while signed in,
  // and auto-sign-out if a long-open tab sat inactive for over 14 days.
  const recordActivity = useCallback(() => {
    if (status !== 'signed-in' || !user) return;
    const now = Date.now();
    const lastMs = lastActiveMsRef.current;

    if (lastMs > 0 && now - lastMs > FOURTEEN_DAYS_MS) {
      void signOutUser().then(() => {
        setUser(null);
        setDisplayName('');
        setUserRecord(null);
        setInactivityNotice(true);
        setStatus('signed-out');
      });
      return;
    }

    if (now - lastMs >= ONE_HOUR_MS && !updatingActivityRef.current) {
      void maybeUpdateLastActive(user.uid, lastMs);
    }
  }, [status, user, maybeUpdateLastActive]);

  useEffect(() => {
    if (status !== 'signed-in' || !user) return;

    const handleInteraction = () => {
      recordActivity();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        recordActivity();
      }
    };

    window.addEventListener('pointerdown', handleInteraction, { passive: true });
    window.addEventListener('keydown', handleInteraction, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('pointerdown', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [status, user, recordActivity]);

  const signInWithGoogle = useCallback(
    async (keepSignedIn: boolean) => {
      setInactivityNotice(false);
      explicitFlowRef.current = 'google-signin';
      try {
        const credential = await firebaseSignInWithGoogle(keepSignedIn);
        const record = await getUserRecord(credential.user.uid);

        if (record) {
          pendingConsentUserRef.current = null;
          await hydrateExistingAccount(credential.user, record);
        } else {
          pendingConsentUserRef.current = credential.user;
          setUser(credential.user);
          setUserRecord(null);
          setStatus('needs-consent');
        }
      } finally {
        explicitFlowRef.current = 'none';
      }
    },
    [hydrateExistingAccount]
  );

  const logInWithEmail = useCallback(
    async (email: string, password: string, keepSignedIn: boolean) => {
      setInactivityNotice(false);
      explicitFlowRef.current = 'email-login';
      try {
        const credential = await signInWithEmail(email, password, keepSignedIn);
        const record = await getUserRecord(credential.user.uid);

        if (record) {
          await hydrateExistingAccount(credential.user, record);
        } else {
          pendingConsentUserRef.current = credential.user;
          setUser(credential.user);
          setUserRecord(null);
          setStatus('needs-consent');
        }
      } finally {
        explicitFlowRef.current = 'none';
      }
    },
    [hydrateExistingAccount]
  );

  const createAccountWithEmail = useCallback(
    async (email: string, password: string, keepSignedIn: boolean) => {
      setInactivityNotice(false);
      explicitFlowRef.current = 'email-signup';
      try {
        const credential = await createEmailAccount(
          email,
          password,
          keepSignedIn
        );
        try {
          const record = await createUserRecordWithConsent(
            credential.user,
            'email'
          );
          lastActiveMsRef.current = Date.now();
          setUser(credential.user);
          setDisplayName(credential.user.displayName ?? '');
          setUserRecord(record);
          setStatus('signed-in');
        } catch (recordError) {
          // If saving the consent record failed, remove the half-created auth user
          await deleteUnconsentedUser(credential.user);
          setUser(null);
          setDisplayName('');
          setUserRecord(null);
          setStatus('signed-out');
          throw recordError;
        }
      } finally {
        explicitFlowRef.current = 'none';
      }
    },
    []
  );

  const completeGoogleConsent = useCallback(async () => {
    const pendingUser = pendingConsentUserRef.current || auth.currentUser;
    if (!pendingUser) {
      setStatus('signed-out');
      return;
    }
    const isGoogle = pendingUser.providerData.some(
      (p) => p.providerId === 'google.com'
    );
    const record = await createUserRecordWithConsent(
      pendingUser,
      isGoogle ? 'google' : 'email'
    );
    pendingConsentUserRef.current = null;
    lastActiveMsRef.current = Date.now();
    setUser(pendingUser);
    setDisplayName(pendingUser.displayName ?? '');
    setUserRecord(record);
    setInactivityNotice(false);
    setStatus('signed-in');
  }, []);

  const cancelPendingConsent = useCallback(async () => {
    const pendingUser = pendingConsentUserRef.current || auth.currentUser;
    pendingConsentUserRef.current = null;
    if (pendingUser) {
      await deleteUnconsentedUser(pendingUser);
    }
    setUser(null);
    setDisplayName('');
    setUserRecord(null);
    setStatus('signed-out');
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    await sendPasswordReset(email);
  }, []);

  const updateDisplayName = useCallback(
    async (nextName: string): Promise<string> => {
      const targetUser = auth.currentUser || user;
      if (!targetUser) {
        throw new Error('Not signed in.');
      }
      const saved = await updateUserDisplayName(targetUser, nextName);
      setDisplayName(saved);
      return saved;
    },
    [user]
  );

  const logOut = useCallback(async () => {
    pendingConsentUserRef.current = null;
    setInactivityNotice(false);
    await signOutUser();
    setUser(null);
    setDisplayName('');
    setUserRecord(null);
    lastActiveMsRef.current = 0;
    setStatus('signed-out');
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        status,
        user,
        displayName,
        userRecord,
        inactivityNotice,
        clearInactivityNotice,
        signInWithGoogle,
        logInWithEmail,
        createAccountWithEmail,
        completeGoogleConsent,
        cancelPendingConsent,
        sendResetEmail,
        updateDisplayName,
        logOut,
        recordActivity,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const context = useContext(FirebaseContext);
  if (!context) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return context;
}

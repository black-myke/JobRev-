import { useEffect, useState, type FormEvent } from 'react';
import { FirebaseError } from 'firebase/app';
import type { LegalDocument } from '../components/ConsentCheckbox';
import { PageHeader } from '../components/PageHeader';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  downloadApplicationsCsv,
  downloadSavedLinksCsv,
} from '../lib/exportCsv';
import {
  deleteUserAccountDataAndAuth,
  getAllUserApplications,
  getAllUserSavedLinks,
  reauthenticateWithGooglePopup,
  reauthenticateWithPassword,
} from '../lib/firebase';
import {
  MAX_DISPLAY_NAME_LENGTH,
  clearNamePromptDismissedForUser,
  markNamePromptDismissedForUser,
} from '../lib/greeting';

interface SettingsPageProps {
  onOpenLegal: (doc: LegalDocument) => void;
}

type DeleteDialogStep = 'closed' | 'reauth' | 'confirm';

const DISMISSED_REMINDERS_STORAGE_KEY = 'jobrev_dismissed_reminders_v1';

function getFirebaseErrorCode(error: unknown): string {
  if (error instanceof FirebaseError) return error.code;
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  return '';
}

function clearDeviceRemindersForUser(uid: string): void {
  try {
    const raw = window.localStorage.getItem(DISMISSED_REMINDERS_STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const prefix = `${uid}:`;
    const remaining = parsed.filter(
      (item): item is string =>
        typeof item === 'string' && !item.startsWith(prefix)
    );
    window.localStorage.setItem(
      DISMISSED_REMINDERS_STORAGE_KEY,
      JSON.stringify(remaining)
    );
  } catch {
    // Ignore localStorage cleanup errors.
  }
}

export function SettingsPage({ onOpenLegal }: SettingsPageProps) {
  const {
    user,
    displayName,
    userRecord,
    updateDisplayName,
    logOut,
    recordActivity,
  } = useFirebase();

  const [firstNameInput, setFirstNameInput] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameNotice, setNameNotice] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [deleteStep, setDeleteStep] = useState<DeleteDialogStep>('closed');
  const [password, setPassword] = useState('');
  const [reauthing, setReauthing] = useState(false);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setFirstNameInput(displayName);
  }, [displayName]);

  const signInMethod: 'google' | 'email' =
    userRecord?.signInMethod ??
    (user?.providerData.some((p) => p.providerId === 'google.com')
      ? 'google'
      : 'email');

  const accountEmail = userRecord?.email || user?.email || 'Signed in';
  const signInLabel =
    signInMethod === 'google'
      ? 'Signed in with Google'
      : 'Signed in with email';

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || savingName) return;
    setSavingName(true);
    setNameNotice(null);
    setNameError(null);
    try {
      const saved = await updateDisplayName(firstNameInput);
      setFirstNameInput(saved);
      markNamePromptDismissedForUser(user.uid);
      recordActivity();
      setNameNotice(saved ? 'Saved.' : 'Name removed.');
    } catch {
      setNameError("We couldn't update your name just now. Please try again.");
    } finally {
      setSavingName(false);
    }
  };

  const handleLogOut = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logOut();
    } catch {
      setLogoutError("We couldn't log you out just now. Try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  const handleExportData = async () => {
    if (!user || exporting) return;
    setExporting(true);
    setExportNotice(null);
    setExportError(null);
    try {
      const [applications, savedLinks] = await Promise.all([
        getAllUserApplications(user.uid),
        getAllUserSavedLinks(user.uid),
      ]);
      downloadApplicationsCsv(applications);
      window.setTimeout(() => {
        downloadSavedLinksCsv(savedLinks);
      }, 250);
      recordActivity();
      if (applications.length === 0 && savedLinks.length === 0) {
        setExportNotice(
          'Nothing to export yet, so the files have headers only.'
        );
      } else {
        setExportNotice(
          'Your files are ready (applications and saved links).'
        );
      }
    } catch {
      setExportError(
        "We couldn't prepare your files just now. Please try again."
      );
    } finally {
      setExporting(false);
    }
  };

  const openDeleteFlow = () => {
    setPassword('');
    setReauthError(null);
    setDeleteError(null);
    setReauthing(false);
    setDeletingAccount(false);
    setDeleteStep('reauth');
  };

  const closeDeleteFlow = () => {
    if (reauthing || deletingAccount) return;
    setDeleteStep('closed');
    setPassword('');
    setReauthError(null);
    setDeleteError(null);
  };

  const handlePasswordReauth = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || reauthing) return;
    setReauthError(null);

    if (!password) {
      setReauthError('Please enter your password to continue.');
      return;
    }

    setReauthing(true);
    try {
      await reauthenticateWithPassword(user, password);
      setPassword('');
      setDeleteError(null);
      setDeleteStep('confirm');
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        setReauthError("That password doesn't match. Try again.");
      } else if (code === 'auth/too-many-requests') {
        setReauthError(
          'Too many tries in a short stretch. Wait a moment and try again.'
        );
      } else if (code === 'auth/network-request-failed') {
        setReauthError(
          "We couldn't reach the sign-in service. Check your connection and try again."
        );
      } else {
        setReauthError("We couldn't verify your password. Please try again.");
      }
    } finally {
      setReauthing(false);
    }
  };

  const handleGoogleReauth = async () => {
    if (!user || reauthing) return;
    setReauthError(null);
    setReauthing(true);
    try {
      await reauthenticateWithGooglePopup(user);
      setDeleteError(null);
      setDeleteStep('confirm');
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (code === 'auth/popup-blocked') {
        setReauthError('Allow pop-ups for this site, then try again.');
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setReauthError(
          'The Google sign-in window closed before finishing. Try again when you are ready.'
        );
      } else if (code === 'auth/user-mismatch') {
        setReauthError(
          'Please sign in with the same Google account you use for JobRev.'
        );
      } else if (code === 'auth/network-request-failed') {
        setReauthError(
          "We couldn't reach Google sign-in. Check your connection and try again."
        );
      } else {
        setReauthError("We couldn't verify your sign-in. Please try again.");
      }
    } finally {
      setReauthing(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (!user || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      const uid = user.uid;
      await deleteUserAccountDataAndAuth(user);
      clearDeviceRemindersForUser(uid);
      clearNamePromptDismissedForUser(uid);
      // Auth deletion automatically signs out and transitions to the Sign-in screen.
    } catch {
      // Never sign the user out if any step failed; allow safe retry.
      setDeletingAccount(false);
      setDeleteError(
        "We couldn't finish deleting your account. Please try again."
      );
    }
  };

  return (
    <div>
      {/* 1. Fraunces title + double rule */}
      <PageHeader title="Settings" />

      <div className="space-y-9">
        {/* 2. ACCOUNT */}
        <section aria-labelledby="settings-account-label">
          <h2
            id="settings-account-label"
            className="font-sans text-[11px] font-medium uppercase tracking-[0.09em] text-muted mb-2.5"
          >
            ACCOUNT
          </h2>
          <div className="border-t border-b border-rule divide-y divide-rule">
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6">
              <span className="text-[15px] text-ink break-all">
                {accountEmail}
              </span>
              <span className="text-sm text-muted whitespace-nowrap shrink-0">
                {signInLabel}
              </span>
            </div>

            <form
              onSubmit={handleSaveName}
              noValidate
              className="py-4 space-y-2.5"
            >
              <label
                htmlFor="settings-first-name"
                className="block text-sm font-medium text-ink"
              >
                First name
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  id="settings-first-name"
                  type="text"
                  autoComplete="given-name"
                  maxLength={MAX_DISPLAY_NAME_LENGTH}
                  disabled={savingName}
                  value={firstNameInput}
                  onChange={(e) => {
                    setFirstNameInput(e.target.value);
                    setNameNotice(null);
                    setNameError(null);
                  }}
                  placeholder="Optional"
                  className="flex-1 min-w-[180px] sm:max-w-[280px] min-h-[44px] px-3 py-2 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base text-ink placeholder:text-muted/70 transition-colors"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper-light hover:bg-rule/35 border border-ink text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                >
                  {savingName ? 'Saving…' : 'Save'}
                </button>
              </div>
              {signInMethod === 'google' && (
                <p className="text-xs text-muted">
                  Changes only your JobRev greeting, not your Google account.
                </p>
              )}
              {nameNotice && (
                <p role="status" className="text-sm text-muted">
                  {nameNotice}
                </p>
              )}
              {nameError && (
                <p role="alert" className="text-sm text-terracotta">
                  {nameError}
                </p>
              )}
            </form>
          </div>
          <p className="mt-2 text-xs italic text-muted">
            You stay signed in until 14 days without activity.
          </p>
        </section>

        {/* 3. YOUR DATA */}
        <section aria-labelledby="settings-data-label">
          <h2
            id="settings-data-label"
            className="font-sans text-[11px] font-medium uppercase tracking-[0.09em] text-muted mb-2.5"
          >
            YOUR DATA
          </h2>

          <button
            type="button"
            onClick={handleExportData}
            disabled={exporting}
            className="w-full min-h-[48px] px-4 py-3 bg-paper-light hover:bg-rule/30 border border-rule rounded-[3px] flex items-center justify-between gap-4 text-left transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            <span className="text-[15px] font-medium text-ink">
              {exporting ? 'Preparing your file…' : 'Export my data'}
            </span>
            <span className="text-xs text-muted whitespace-nowrap shrink-0">
              Spreadsheet file
            </span>
          </button>

          {exportNotice && (
            <p role="status" className="mt-2.5 text-sm text-muted">
              {exportNotice}
            </p>
          )}
          {exportError && (
            <p role="alert" className="mt-2.5 text-sm text-terracotta">
              {exportError}
            </p>
          )}
        </section>

        {/* 4. LEGAL */}
        <section aria-labelledby="settings-legal-label">
          <h2
            id="settings-legal-label"
            className="font-sans text-[11px] font-medium uppercase tracking-[0.09em] text-muted mb-2.5"
          >
            LEGAL
          </h2>
          <div className="border-t border-b border-rule divide-y divide-rule">
            <a
              href="/terms"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onOpenLegal('terms');
                }
              }}
              className="w-full min-h-[48px] py-3 flex items-center justify-between gap-4 text-left text-[15px] text-ink hover:text-terracotta transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
            >
              <span>Terms of Service</span>
              <span aria-hidden="true" className="text-muted text-sm">
                &rarr;
              </span>
            </a>
            <a
              href="/privacy"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onOpenLegal('privacy');
                }
              }}
              className="w-full min-h-[48px] py-3 flex items-center justify-between gap-4 text-left text-[15px] text-ink hover:text-terracotta transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
            >
              <span>Privacy Policy</span>
              <span aria-hidden="true" className="text-muted text-sm">
                &rarr;
              </span>
            </a>
          </div>
          <p className="mt-2 text-xs text-muted">
            Version v1, effective 30th November, 2026
          </p>
        </section>

        {/* 5. Log out */}
        <div>
          <button
            type="button"
            onClick={handleLogOut}
            disabled={loggingOut}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-paper-light hover:bg-rule/35 border border-ink text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
          {logoutError && (
            <p role="alert" className="mt-2.5 text-sm text-terracotta">
              {logoutError}
            </p>
          )}
        </div>

        {/* 6. DANGER ZONE */}
        <section aria-labelledby="settings-danger-label" className="pt-2">
          <div className="h-[2px] w-full bg-ink mb-5" aria-hidden="true" />
          <h2
            id="settings-danger-label"
            className="font-sans text-[11px] font-medium uppercase tracking-[0.09em] text-terracotta mb-3"
          >
            DANGER ZONE
          </h2>

          <button
            type="button"
            onClick={openDeleteFlow}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper-light hover:bg-terracotta/10 border border-terracotta text-terracotta text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            Delete my account
          </button>
          <p className="mt-2.5 text-xs leading-relaxed text-muted max-w-prose">
            Permanently removes your login and every saved application, saved
            link, note, and job description. It cannot be undone.
          </p>
        </section>
      </div>

      {/* Legal & support footer */}
      <footer className="mt-10 pt-4 border-t border-rule">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          <a
            href="/terms"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onOpenLegal('terms');
              }
            }}
            className="min-h-[44px] inline-flex items-center px-1 hover:text-ink underline underline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
          >
            Terms
          </a>
          <span aria-hidden="true">&middot;</span>
          <a
            href="/privacy"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onOpenLegal('privacy');
              }
            }}
            className="min-h-[44px] inline-flex items-center px-1 hover:text-ink underline underline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
          >
            Privacy
          </a>
          <span aria-hidden="true">&middot;</span>
          <a
            href="mailto:jobrev.support@gmail.com"
            className="min-h-[44px] inline-flex items-center px-1 hover:text-ink underline underline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
          >
            jobrev.support@gmail.com
          </a>
        </div>
      </footer>

      {/* Delete My Account two-step dialog */}
      {deleteStep !== 'closed' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-dialog-title"
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-5"
        >
          <div className="w-full max-w-md bg-paper-light border border-ink rounded-[3px] p-6">
            {deleteStep === 'reauth' ? (
              <div>
                <h2
                  id="delete-account-dialog-title"
                  className="font-serif text-xl font-medium text-ink leading-snug"
                >
                  Confirm it&apos;s you
                </h2>
                <p className="mt-2 text-sm text-muted leading-relaxed">
                  {signInMethod === 'google'
                    ? 'Before we remove your account, sign in with Google once more to confirm.'
                    : 'Before we remove your account, enter your password to confirm.'}
                </p>

                {signInMethod === 'google' ? (
                  <div className="mt-5 space-y-4">
                    {reauthError && (
                      <p role="alert" className="text-sm text-terracotta">
                        {reauthError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        disabled={reauthing}
                        onClick={closeDeleteFlow}
                        className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper hover:bg-rule/45 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={reauthing}
                        onClick={handleGoogleReauth}
                        className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                      >
                        {reauthing
                          ? 'Checking…'
                          : 'Sign in with Google again'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handlePasswordReauth}
                    noValidate
                    className="mt-5 space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="delete-reauth-password"
                        className="block text-sm font-medium text-ink mb-1.5"
                      >
                        Password
                      </label>
                      <input
                        id="delete-reauth-password"
                        type="password"
                        autoComplete="current-password"
                        autoFocus
                        value={password}
                        disabled={reauthing}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 bg-paper border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base text-ink"
                      />
                    </div>

                    {reauthError && (
                      <p role="alert" className="text-sm text-terracotta">
                        {reauthError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        disabled={reauthing}
                        onClick={closeDeleteFlow}
                        className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper hover:bg-rule/45 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={reauthing}
                        className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                      >
                        {reauthing ? 'Checking…' : 'Continue'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div>
                <h2
                  id="delete-account-dialog-title"
                  className="font-serif text-xl font-medium text-ink leading-snug"
                >
                  Delete your account?
                </h2>
                <p className="mt-2.5 text-sm text-ink/85 leading-relaxed">
                  This permanently removes your login and every saved
                  application, saved link, note, and job description. It cannot
                  be undone.
                </p>

                {deletingAccount && (
                  <p role="status" className="mt-4 text-sm text-muted">
                    Deleting everything...
                  </p>
                )}

                {!deletingAccount && deleteError && (
                  <p role="alert" className="mt-4 text-sm text-terracotta">
                    {deleteError}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={closeDeleteFlow}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper hover:bg-rule/45 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                  >
                    Keep my account
                  </button>
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={handleConfirmDeleteAccount}
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                  >
                    {deletingAccount ? 'Deleting…' : 'Delete my account'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useRef, useState, type FormEvent } from 'react';
import {
  ConsentCheckbox,
  type LegalDocument,
} from '../components/ConsentCheckbox';
import { useFirebase } from '../contexts/FirebaseContext';
import { getFriendlyAuthError } from '../lib/authErrors';

interface SignInPageProps {
  onOpenLegal: (doc: LegalDocument) => void;
}

type AuthMode = 'login' | 'signup';

export function SignInPage({ onOpenLegal }: SignInPageProps) {
  const {
    inactivityNotice,
    signInWithGoogle,
    logInWithEmail,
    createAccountWithEmail,
    sendResetEmail,
  } = useFirebase();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [consentChecked, setConsentChecked] = useState(false);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setInfoMessage(null);
    if (nextMode === 'signup') {
      setConsentChecked(false);
    }
  };

  const handleGoogleClick = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle(keepSignedIn);
    } catch (err) {
      setErrorMessage(getFriendlyAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your email address.');
      emailInputRef.current?.focus();
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }
    if (mode === 'signup' && !consentChecked) {
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await logInWithEmail(trimmedEmail, password, keepSignedIn);
      } else {
        await createAccountWithEmail(trimmedEmail, password, keepSignedIn);
      }
    } catch (err) {
      setErrorMessage(getFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage(
        'Enter your email address above first, then click Forgot password again.'
      );
      emailInputRef.current?.focus();
      return;
    }

    setResetBusy(true);
    try {
      await sendResetEmail(trimmedEmail);
      setInfoMessage(
        `We sent a password reset link to ${trimmedEmail}. Check your inbox in a moment.`
      );
    } catch (err) {
      setErrorMessage(getFriendlyAuthError(err));
    } finally {
      setResetBusy(false);
    }
  };

  const isSubmitDisabled =
    busy || googleBusy || (mode === 'signup' && !consentChecked);

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <main className="flex-1 w-full max-w-[440px] mx-auto px-5 sm:px-6 pt-10 sm:pt-16 pb-10 flex flex-col justify-between">
        <div>
          <header className="mb-8">
            <h1 className="sr-only">JobRev</h1>
            <div className="pb-1">
              <img
                src="/assets/aistudio/jobrev_wide_app_9b656242.png"
                alt="JobRev"
                width={726}
                height={247}
                className="h-10 sm:h-11 w-auto block"
              />
            </div>
            <div className="mt-5" aria-hidden="true">
              <div className="h-[2px] w-full bg-ink" />
              <div className="mt-[3px] h-[1px] w-full bg-rule" />
            </div>
            <p className="mt-4 font-serif text-[1.125rem] sm:text-[1.25rem] leading-snug text-muted [text-wrap:balance]">
              Your job-hunt journal. Paste a job, keep track.
            </p>
          </header>

          {inactivityNotice && (
            <div
              role="status"
              className="mb-6 bg-paper-light border border-rule rounded-[3px] px-4 py-3 text-sm leading-relaxed text-ink"
            >
              You were away for a while, so we signed you out. Welcome back.
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={busy || googleBusy}
            className="w-full min-h-[46px] px-4 py-2.5 bg-paper-light hover:bg-rule/35 border border-ink/75 text-ink text-sm font-medium rounded-[3px] flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                fill="#4285F4"
                d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
              />
              <path
                fill="#34A853"
                d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
              />
              <path
                fill="#FBBC05"
                d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
              />
              <path
                fill="#EA4335"
                d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
              />
            </svg>
            <span>
              {googleBusy ? 'Connecting to Google…' : 'Continue with Google'}
            </span>
          </button>

          <div className="my-7 flex items-center gap-4" aria-hidden="true">
            <div className="h-[1px] flex-1 bg-rule" />
            <span className="text-xs text-muted whitespace-nowrap">
              or use email
            </span>
            <div className="h-[1px] flex-1 bg-rule" />
          </div>

          <div
            role="tablist"
            aria-label="Account mode"
            className="grid grid-cols-2 border-b border-rule mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[44px] pb-2.5 text-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-terracotta ${
                mode === 'login'
                  ? 'border-b-2 border-terracotta -mb-[1px] text-terracotta font-medium'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`min-h-[44px] pb-2.5 text-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-terracotta ${
                mode === 'signup'
                  ? 'border-b-2 border-terracotta -mb-[1px] text-terracotta font-medium'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-ink mb-1.5"
              >
                Email
              </label>
              <input
                ref={emailInputRef}
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base text-ink placeholder:text-muted/65 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <label
                  htmlFor="auth-password"
                  className="text-sm font-medium text-ink"
                >
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={resetBusy}
                    className="inline-flex items-center min-h-[44px] px-1 -mr-1 text-sm text-terracotta hover:text-terracotta/80 underline underline-offset-2 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
                  >
                    {resetBusy ? 'Sending…' : 'Forgot password?'}
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'login' ? 'Your password' : 'At least 6 characters'
                }
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base text-ink placeholder:text-muted/65 transition-colors"
              />
            </div>

            <div className="pt-1 space-y-2">
              <label
                htmlFor="keep-signed-in"
                className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none"
              >
                <input
                  id="keep-signed-in"
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(e) => setKeepSignedIn(e.target.checked)}
                  className="h-5 w-5 shrink-0 rounded-[3px] border border-rule bg-paper-light accent-terracotta cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                />
                <span className="text-sm text-ink">Keep me signed in</span>
              </label>

              {mode === 'signup' && (
                <ConsentCheckbox
                  id="signup-consent"
                  checked={consentChecked}
                  onChange={setConsentChecked}
                />
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="bg-paper-light border border-terracotta/50 rounded-[3px] px-3.5 py-2.5 text-sm leading-relaxed text-terracotta"
              >
                {errorMessage}
              </div>
            )}

            {infoMessage && (
              <div
                role="status"
                className="bg-paper-light border border-rule rounded-[3px] px-3.5 py-2.5 text-sm leading-relaxed text-ink"
              >
                {infoMessage}
              </div>
            )}

            <div className="pt-2">
              {mode === 'login' ? (
                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  className="w-full min-h-[46px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                >
                  {busy ? 'Logging in…' : 'Log in'}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  className={`w-full min-h-[46px] px-5 py-2.5 text-sm font-medium rounded-[3px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
                    consentChecked
                      ? 'bg-terracotta hover:bg-terracotta/90 text-paper-light cursor-pointer disabled:opacity-60'
                      : 'bg-rule text-muted cursor-not-allowed'
                  }`}
                >
                  {busy ? 'Creating account…' : 'Create account'}
                </button>
              )}
            </div>
          </form>
        </div>

        <footer className="mt-12 pt-4 border-t border-rule flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-muted">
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
        </footer>
      </main>
    </div>
  );
}

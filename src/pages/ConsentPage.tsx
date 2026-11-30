import { useState } from 'react';
import { ConsentCheckbox } from '../components/ConsentCheckbox';
import { PageHeader } from '../components/PageHeader';
import { useFirebase } from '../contexts/FirebaseContext';
import { getFriendlyAuthError } from '../lib/authErrors';

export function ConsentPage() {
  const { user, completeGoogleConsent, cancelPendingConsent } = useFirebase();
  const [consentChecked, setConsentChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleContinue = async () => {
    if (!consentChecked || busy) return;
    setErrorMessage(null);
    setBusy(true);
    try {
      await completeGoogleConsent();
    } catch (err) {
      setErrorMessage(getFriendlyAuthError(err));
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (cancelling || busy) return;
    setCancelling(true);
    await cancelPendingConsent();
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <main className="flex-1 w-full max-w-[460px] mx-auto px-5 sm:px-6 pt-10 sm:pt-16 pb-10 flex flex-col justify-between">
        <div>
          <div className="mb-8">
            <img
              src="/assets/aistudio/jobrev_wide_app_9b656242.png"
              alt="JobRev"
              width={726}
              height={247}
              className="h-8 w-auto block"
            />
          </div>

          <PageHeader title="One last step" />

          <div className="space-y-6">
            <div className="space-y-1.5">
              {user?.email && (
                <p className="text-sm text-muted">
                  Signing in as <span className="text-ink">{user.email}</span>
                </p>
              )}
              <p className="text-[15px] leading-relaxed text-ink">
                Before we set up your journal, please confirm that you are happy
                with how JobRev handles your account.
              </p>
            </div>

            <div className="border-t border-b border-rule py-4">
              <ConsentCheckbox
                id="google-consent"
                checked={consentChecked}
                onChange={setConsentChecked}
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="bg-paper-light border border-terracotta/50 rounded-[3px] px-3.5 py-2.5 text-sm leading-relaxed text-terracotta"
              >
                {errorMessage}
              </div>
            )}

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleContinue}
                disabled={!consentChecked || busy || cancelling}
                className={`w-full min-h-[46px] px-5 py-2.5 text-sm font-medium rounded-[3px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
                  consentChecked
                    ? 'bg-terracotta hover:bg-terracotta/90 text-paper-light cursor-pointer disabled:opacity-60'
                    : 'bg-rule text-muted cursor-not-allowed'
                }`}
              >
                {busy ? 'Setting up your journal…' : 'Continue'}
              </button>

              <button
                type="button"
                onClick={handleCancel}
                disabled={busy || cancelling}
                className="w-full min-h-[44px] px-4 py-2 text-sm text-muted hover:text-ink underline underline-offset-2 transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[3px]"
              >
                {cancelling ? 'Returning…' : 'Cancel and go back'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

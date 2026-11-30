import { FirebaseError } from 'firebase/app';

export function getFriendlyAuthError(error: unknown): string {
  const code =
    error instanceof FirebaseError
      ? error.code
      : typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';

  switch (code) {
    case 'auth/wrong-password':
      return "That password doesn't match. Try again.";
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return "That email or password doesn't match. Try again.";
    case 'auth/user-not-found':
      return "We couldn't find an account with that email. Try creating one instead.";
    case 'auth/email-already-in-use':
      return 'There is already an account with that email. Try logging in instead.';
    case 'auth/weak-password':
      return 'Please pick a password with at least 6 characters.';
    case 'auth/invalid-email':
      return "That doesn't look like a valid email address. Check for typos and try again.";
    case 'auth/missing-email':
      return 'Enter your email address first so we know where to send the reset link.';
    case 'auth/missing-password':
      return 'Please enter your password to continue.';
    case 'auth/too-many-requests':
      return 'Too many tries in a short stretch. Take a moment and try again shortly.';
    case 'auth/popup-closed-by-user':
      return 'The Google sign-in window was closed before finishing. Try again whenever you are ready.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in was interrupted. Try clicking Continue with Google again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/network-request-failed':
      return "We couldn't reach the sign-in service. Check your connection and try again.";
    case 'auth/user-disabled':
      return 'This account is currently paused. Please get in touch if that seems wrong.';
    case 'auth/operation-not-allowed':
      return 'That sign-in method is not turned on right now.';
    case 'auth/requires-recent-login':
      return 'Please sign in again to finish that step.';
    default:
      return 'Something went wrong on our end. Please try again in a moment.';
  }
}

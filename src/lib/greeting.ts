export const MAX_DISPLAY_NAME_LENGTH = 40;
export const MAX_GREETING_NAME_LENGTH = 20;
const NAME_PROMPT_DISMISSED_STORAGE_KEY = 'jobrev_name_prompt_dismissed_v1';

/**
 * Extracts and tidies a user's first name from Firebase Auth displayName:
 * trims whitespace, takes the first word, cuts to 20 characters,
 * capitalizes the first letter and leaves the rest as given.
 */
export function formatGreetingFirstName(
  displayName: string | null | undefined
): string {
  if (typeof displayName !== 'string') return '';
  const trimmed = displayName.trim();
  if (!trimmed) return '';

  const firstWord = trimmed.split(/\s+/)[0] ?? '';
  if (!firstWord) return '';

  const chars = Array.from(firstWord).slice(0, MAX_GREETING_NAME_LENGTH);
  if (chars.length === 0) return '';

  return chars[0].toLocaleUpperCase() + chars.slice(1).join('');
}

export function getTimeGreetingBase(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function formatPersonalGreeting(
  displayName: string | null | undefined,
  date: Date = new Date()
): string {
  const base = getTimeGreetingBase(date);
  const firstName = formatGreetingFirstName(displayName);
  return firstName ? `${base}, ${firstName}` : base;
}

function loadDismissedPromptUids(): Set<string> {
  try {
    const raw = window.localStorage.getItem(NAME_PROMPT_DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string')
    );
  } catch {
    return new Set();
  }
}

export function isNamePromptDismissedForUser(uid: string): boolean {
  if (!uid) return false;
  return loadDismissedPromptUids().has(uid);
}

export function markNamePromptDismissedForUser(uid: string): void {
  if (!uid) return;
  try {
    const next = loadDismissedPromptUids();
    next.add(uid);
    window.localStorage.setItem(
      NAME_PROMPT_DISMISSED_STORAGE_KEY,
      JSON.stringify(Array.from(next))
    );
  } catch {
    // Ignore localStorage unavailability.
  }
}

export function clearNamePromptDismissedForUser(uid: string): void {
  if (!uid) return;
  try {
    const next = loadDismissedPromptUids();
    if (!next.delete(uid)) return;
    if (next.size === 0) {
      window.localStorage.removeItem(NAME_PROMPT_DISMISSED_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        NAME_PROMPT_DISMISSED_STORAGE_KEY,
        JSON.stringify(Array.from(next))
      );
    }
  } catch {
    // Ignore localStorage unavailability.
  }
}

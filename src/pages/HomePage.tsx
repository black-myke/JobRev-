import { useEffect, useMemo, useRef, useState } from 'react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  diffCalendarDays,
  formatShortDate,
  getLocalTodayDateString,
} from '../lib/dateUtils';
import {
  REPLY_STATUSES,
  subscribeToApplications,
  updateApplicationStatus,
  type ApplicationRecord,
  type ApplicationStatus,
} from '../lib/firebase';

interface HomePageProps {
  onOpenAdd: () => void;
  onOpenApplications: () => void;
  onSelectApplication: (application: ApplicationRecord) => void;
  confirmationMessage?: string | null;
  onDismissConfirmation?: () => void;
}

type ReminderKind = 'deadline' | 'followup';

interface HomeReminder {
  dismissKey: string;
  kind: ReminderKind;
  application: ApplicationRecord;
  title: string;
  subtitle: string;
  sortValue: number;
}

const DISMISSED_REMINDERS_STORAGE_KEY = 'jobrev_dismissed_reminders_v1';
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function getLocalGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning.';
  if (hour < 18) return 'Good afternoon.';
  return 'Good evening.';
}

function getStatusColorClass(status: ApplicationStatus): string {
  if (
    status === 'Online test' ||
    status === 'Interview' ||
    status === 'Waiting for offer' ||
    status === 'Offer received'
  ) {
    return 'text-[#C2552D]';
  }
  if (status === 'Not gotten') {
    return 'text-[#9A8F82]';
  }
  return 'text-[#6B6055]';
}

function loadDismissedReminderKeys(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_REMINDERS_STORAGE_KEY);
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

function saveDismissedReminderKeys(keys: Set<string>): void {
  try {
    window.localStorage.setItem(
      DISMISSED_REMINDERS_STORAGE_KEY,
      JSON.stringify(Array.from(keys))
    );
  } catch {
    // Ignore storage errors if localStorage is unavailable.
  }
}

function makeReminderDismissKey(
  uid: string,
  applicationId: string,
  kind: ReminderKind,
  deadline: string
): string {
  return `${uid}:${applicationId}:${kind}:${deadline.trim()}`;
}

function getAutoNoResponseStartDate(app: ApplicationRecord): string | null {
  const hasAppliedDate = DATE_RE.test(app.dateApplied.trim());
  const hasDeadline = DATE_RE.test(app.deadline.trim());
  const dateApplied = hasAppliedDate ? app.dateApplied.trim() : '';
  const deadline = hasDeadline ? app.deadline.trim() : '';

  if (dateApplied && deadline) {
    return deadline > dateApplied ? deadline : dateApplied;
  }
  if (dateApplied) return dateApplied;
  if (deadline) return deadline;
  return null;
}

function shouldAutoMarkNoResponse(
  app: ApplicationRecord,
  todayStr: string
): boolean {
  if (!app.applied) return false;
  if (app.status !== 'Pending') return false;
  if (app.statusHistory.some((entry) => entry.status === 'No response')) {
    return false;
  }
  const startDate = getAutoNoResponseStartDate(app);
  if (!startDate) return false;
  const elapsed = diffCalendarDays(startDate, todayStr);
  return elapsed !== null && elapsed > 21;
}

function getCreatedSortMillis(app: ApplicationRecord): number {
  if (app.createdAt) return app.createdAt.toMillis();
  const firstHist = app.statusHistory[0]?.date;
  if (firstHist) return firstHist.toMillis();
  return 0;
}

export function HomePage({
  onOpenAdd,
  onOpenApplications,
  onSelectApplication,
  confirmationMessage,
  onDismissConfirmation,
}: HomePageProps) {
  const { user, recordActivity } = useFirebase();

  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() =>
    loadDismissedReminderKeys()
  );
  const [showAllReminders, setShowAllReminders] = useState(false);
  const [autoMovedNotice, setAutoMovedNotice] = useState<string | null>(null);

  const autoProcessedIdsRef = useRef<Set<string>>(new Set());
  const autoMovedTotalRef = useRef(0);

  useEffect(() => {
    autoProcessedIdsRef.current = new Set();
    autoMovedTotalRef.current = 0;
    setAutoMovedNotice(null);

    if (!user) {
      setApplications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);

    const unsubscribe = subscribeToApplications(
      user.uid,
      (items) => {
        setApplications(items);
        setLoading(false);
        setLoadError(null);
      },
      () => {
        setLoading(false);
        setLoadError(
          "We couldn't open your journal just now. Check your connection and refresh."
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user]);

  // Automatic 'No response' rule: runs when Home loads for the signed-in user's applications.
  useEffect(() => {
    if (!user || loading || applications.length === 0) return;

    const todayStr = getLocalTodayDateString();
    const candidates = applications.filter(
      (app) =>
        !autoProcessedIdsRef.current.has(app.id) &&
        shouldAutoMarkNoResponse(app, todayStr)
    );

    if (candidates.length === 0) return;

    for (const app of candidates) {
      autoProcessedIdsRef.current.add(app.id);
    }

    let cancelled = false;

    const runAutoRule = async () => {
      const results = await Promise.allSettled(
        candidates.map((app) =>
          updateApplicationStatus(user.uid, app, 'No response', todayStr)
        )
      );

      if (cancelled) return;

      let succeeded = 0;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          succeeded += 1;
        } else {
          autoProcessedIdsRef.current.delete(candidates[index].id);
        }
      });

      if (succeeded > 0) {
        autoMovedTotalRef.current += succeeded;
        const total = autoMovedTotalRef.current;
        setAutoMovedNotice(
          `We moved ${total} ${total === 1 ? 'application' : 'applications'} to No response after three weeks of silence.`
        );
        recordActivity();
      }
    };

    void runAutoRule();

    return () => {
      cancelled = true;
    };
  }, [user, loading, applications, recordActivity]);

  const greeting = getLocalGreeting();
  const todayStr = getLocalTodayDateString();

  const stats = useMemo(() => {
    const appliedApps = applications.filter((app) => app.applied);
    const totalApplied = appliedApps.length;
    let pending = 0;
    let interviews = 0;
    let offers = 0;
    let notGotten = 0;
    let replies = 0;

    for (const app of appliedApps) {
      if (app.status === 'Pending') pending += 1;
      if (app.status === 'Interview') interviews += 1;
      if (app.status === 'Offer received') offers += 1;
      if (app.status === 'Not gotten') notGotten += 1;
      if (REPLY_STATUSES.has(app.status)) replies += 1;
    }

    const responseRate =
      totalApplied === 0
        ? '—'
        : `${Math.round((replies / totalApplied) * 100)}%`;

    return {
      applied: totalApplied,
      pending,
      interviews,
      offers,
      notGotten,
      responseRate,
    };
  }, [applications]);

  const reminders = useMemo<HomeReminder[]>(() => {
    if (!user) return [];

    const deadlineReminders: HomeReminder[] = [];
    const followUpReminders: HomeReminder[] = [];

    for (const app of applications) {
      const titleLabel =
        app.jobTitle.trim() || app.companyName.trim() || 'Untitled role';

      if (!app.applied && app.deadline.trim()) {
        const daysUntil = diffCalendarDays(todayStr, app.deadline);
        if (daysUntil !== null && daysUntil >= 0 && daysUntil <= 3) {
          const dismissKey = makeReminderDismissKey(
            user.uid,
            app.id,
            'deadline',
            app.deadline
          );
          if (!dismissedKeys.has(dismissKey)) {
            let timingLabel: string;
            if (daysUntil === 0) {
              timingLabel = 'Deadline today';
            } else if (daysUntil === 1) {
              timingLabel = 'Deadline tomorrow';
            } else {
              timingLabel = `Deadline in ${daysUntil} days`;
            }

            deadlineReminders.push({
              dismissKey,
              kind: 'deadline',
              application: app,
              title: `${timingLabel}: ${titleLabel}`,
              subtitle: 'Saved, not applied yet',
              sortValue: daysUntil,
            });
          }
        }
      }

      if (app.applied && app.status === 'Pending' && app.dateApplied.trim()) {
        const daysSince = diffCalendarDays(app.dateApplied, todayStr);
        if (daysSince !== null && daysSince >= 7) {
          const dismissKey = makeReminderDismissKey(
            user.uid,
            app.id,
            'followup',
            app.deadline
          );
          if (!dismissedKeys.has(dismissKey)) {
            followUpReminders.push({
              dismissKey,
              kind: 'followup',
              application: app,
              title: `No feedback for ${daysSince} days: ${titleLabel}`,
              subtitle: 'Time for a polite follow-up',
              sortValue: daysSince,
            });
          }
        }
      }
    }

    deadlineReminders.sort(
      (a, b) =>
        a.sortValue - b.sortValue ||
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
    );

    followUpReminders.sort(
      (a, b) =>
        b.sortValue - a.sortValue ||
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
    );

    return [...deadlineReminders, ...followUpReminders];
  }, [user, applications, todayStr, dismissedKeys]);

  const recentApplications = useMemo(() => {
    return [...applications]
      .sort((a, b) => {
        const createdDiff = getCreatedSortMillis(b) - getCreatedSortMillis(a);
        if (createdDiff !== 0) return createdDiff;
        if (a.dateApplied !== b.dateApplied) {
          return b.dateApplied.localeCompare(a.dateApplied);
        }
        return b.id.localeCompare(a.id);
      })
      .slice(0, 5);
  }, [applications]);

  const handleDismissReminder = (dismissKey: string) => {
    setDismissedKeys((prev) => {
      const next = new Set(prev);
      next.add(dismissKey);
      saveDismissedReminderKeys(next);
      return next;
    });
  };

  const visibleReminders = showAllReminders
    ? reminders
    : reminders.slice(0, 4);

  return (
    <div>
      {/* Quiet top notices */}
      {autoMovedNotice && (
        <div
          role="status"
          className="mb-5 bg-paper-light border border-rule rounded-[3px] px-4 py-3 flex items-center justify-between gap-4 text-sm text-ink"
        >
          <span>{autoMovedNotice}</span>
          <button
            type="button"
            onClick={() => setAutoMovedNotice(null)}
            aria-label="Dismiss message"
            className="text-muted hover:text-ink text-xs underline underline-offset-2 min-h-[44px] inline-flex items-center px-1 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {confirmationMessage && (
        <div
          role="status"
          className="mb-5 bg-paper-light border border-rule rounded-[3px] px-4 py-3 flex items-center justify-between gap-4 text-sm text-ink"
        >
          <span>{confirmationMessage}</span>
          {onDismissConfirmation && (
            <button
              type="button"
              onClick={onDismissConfirmation}
              aria-label="Dismiss message"
              className="text-muted hover:text-ink text-xs underline underline-offset-2 min-h-[44px] inline-flex items-center px-1 shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* 1. Time-aware greeting */}
      <header className="mb-7">
        <h1 className="font-serif text-[2rem] sm:text-[2.375rem] font-medium leading-[1.14] tracking-[-0.02em] text-ink [text-wrap:balance]">
          {greeting}
        </h1>
        <p className="mt-1.5 font-serif text-lg sm:text-xl font-normal text-muted leading-snug">
          Here is where things stand.
        </p>
      </header>

      {loading ? (
        <div className="py-8 border-t border-b border-rule">
          <p role="status" className="text-[15px] text-muted">
            Opening your journal...
          </p>
        </div>
      ) : loadError ? (
        <div className="py-8 border-t border-b border-rule">
          <p role="alert" className="text-[15px] text-terracotta">
            {loadError}
          </p>
        </div>
      ) : applications.length === 0 ? (
        /* 6. Empty state */
        <section
          aria-label="Get started"
          className="pt-7 pb-10 border-t border-rule"
        >
          <p className="text-[15px] leading-relaxed text-ink max-w-prose">
            Nothing here yet. Paste your first job and let&apos;s get started.
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
            >
              Add application
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-9">
          {/* 2. Counts strip */}
          <section aria-label="Application counts">
            {/* Phone: two rows (4 then 2) */}
            <div className="md:hidden border-y border-rule">
              <div className="grid grid-cols-4 divide-x divide-rule">
                <div className="py-3.5 px-1 text-center min-w-0">
                  <div className="font-serif text-[1.625rem] font-medium leading-none text-ink tabular-nums">
                    {stats.applied}
                  </div>
                  <div className="mt-2 text-[9.5px] sm:text-[10px] font-medium uppercase tracking-[0.03em] sm:tracking-[0.07em] text-muted">
                    Applied
                  </div>
                </div>
                <div className="py-3.5 px-1 text-center min-w-0">
                  <div className="font-serif text-[1.625rem] font-medium leading-none text-ink tabular-nums">
                    {stats.pending}
                  </div>
                  <div className="mt-2 text-[9.5px] sm:text-[10px] font-medium uppercase tracking-[0.03em] sm:tracking-[0.07em] text-muted">
                    Pending
                  </div>
                </div>
                <div className="py-3.5 px-1 text-center min-w-0">
                  <div className="font-serif text-[1.625rem] font-medium leading-none text-ink tabular-nums">
                    {stats.interviews}
                  </div>
                  <div className="mt-2 text-[9.5px] sm:text-[10px] font-medium uppercase tracking-[0.03em] sm:tracking-[0.07em] text-muted">
                    Interviews
                  </div>
                </div>
                <div className="py-3.5 px-1 text-center min-w-0">
                  <div className="font-serif text-[1.625rem] font-medium leading-none text-ink tabular-nums">
                    {stats.offers}
                  </div>
                  <div className="mt-2 text-[9.5px] sm:text-[10px] font-medium uppercase tracking-[0.03em] sm:tracking-[0.07em] text-muted">
                    Offers
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x divide-rule border-t border-rule">
                <div className="py-3.5 px-3 text-center">
                  <div className="font-serif text-[1.625rem] font-medium leading-none text-ink tabular-nums">
                    {stats.notGotten}
                  </div>
                  <div className="mt-2 text-[10px] font-medium uppercase tracking-[0.07em] text-muted">
                    Not gotten
                  </div>
                </div>
                <div className="py-3.5 px-3 text-center">
                  <div className="font-serif text-[1.625rem] font-medium leading-none text-terracotta tabular-nums">
                    {stats.responseRate}
                  </div>
                  <div className="mt-2 text-[10px] font-medium uppercase tracking-[0.07em] text-muted">
                    Response rate
                  </div>
                </div>
              </div>
            </div>

            {/* Wide screen: all six in one row */}
            <div className="hidden md:grid md:grid-cols-6 divide-x divide-rule border-y border-rule">
              <div className="py-4 px-3 first:pl-0">
                <div className="font-serif text-[2rem] font-medium leading-none text-ink tabular-nums">
                  {stats.applied}
                </div>
                <div className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Applied
                </div>
              </div>
              <div className="py-4 px-3">
                <div className="font-serif text-[2rem] font-medium leading-none text-ink tabular-nums">
                  {stats.pending}
                </div>
                <div className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Pending
                </div>
              </div>
              <div className="py-4 px-3">
                <div className="font-serif text-[2rem] font-medium leading-none text-ink tabular-nums">
                  {stats.interviews}
                </div>
                <div className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Interviews
                </div>
              </div>
              <div className="py-4 px-3">
                <div className="font-serif text-[2rem] font-medium leading-none text-ink tabular-nums">
                  {stats.offers}
                </div>
                <div className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Offers
                </div>
              </div>
              <div className="py-4 px-3">
                <div className="font-serif text-[2rem] font-medium leading-none text-ink tabular-nums">
                  {stats.notGotten}
                </div>
                <div className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Not gotten
                </div>
              </div>
              <div className="py-4 px-3 last:pr-0">
                <div className="font-serif text-[2rem] font-medium leading-none text-terracotta tabular-nums">
                  {stats.responseRate}
                </div>
                <div className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Response rate
                </div>
              </div>
            </div>
          </section>

          {/* 3. Thick ink rule + Needs attention + Reminders */}
          <section aria-labelledby="home-attention-heading">
            <div className="h-[2px] w-full bg-ink mb-5" aria-hidden="true" />
            <h2
              id="home-attention-heading"
              className="font-serif text-xl sm:text-2xl font-medium text-ink"
            >
              Needs attention
            </h2>

            {reminders.length === 0 ? (
              <p className="mt-3 text-[15px] text-muted leading-relaxed">
                Nothing needs you right now. Nice.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {visibleReminders.map((reminder) => {
                  const isDeadline = reminder.kind === 'deadline';
                  return (
                    <div
                      key={reminder.dismissKey}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectApplication(reminder.application)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectApplication(reminder.application);
                        }
                      }}
                      className={`bg-paper-light rounded-[3px] px-4 py-3 flex items-center justify-between gap-4 transition-colors hover:bg-rule/25 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
                        isDeadline
                          ? 'border border-terracotta/75 border-l-[3px] border-l-terracotta'
                          : 'border border-rule'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[15px] font-medium leading-snug text-ink break-words">
                          {reminder.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {reminder.subtitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDismissReminder(reminder.dismissKey);
                        }}
                        className="text-xs text-muted hover:text-ink underline underline-offset-2 min-h-[44px] inline-flex items-center px-1 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-terracotta rounded-[2px]"
                      >
                        Dismiss
                      </button>
                    </div>
                  );
                })}

                {reminders.length > 4 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllReminders((prev) => !prev)}
                      className="text-sm font-medium text-terracotta hover:text-terracotta/80 underline underline-offset-2 min-h-[44px] inline-flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
                    >
                      {showAllReminders
                        ? 'Show fewer'
                        : `Show all (${reminders.length})`}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. Add application button under reminders */}
            <div className="mt-6">
              <button
                type="button"
                onClick={onOpenAdd}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                Add application
              </button>
            </div>
          </section>

          {/* 5. Recent applications */}
          <section aria-labelledby="home-recent-heading" className="pt-1">
            <div className="flex items-center justify-between gap-4 pb-2 border-b border-rule">
              <h2
                id="home-recent-heading"
                className="font-serif text-xl sm:text-2xl font-medium text-ink"
              >
                Recent applications
              </h2>
              <button
                type="button"
                onClick={onOpenApplications}
                className="text-sm font-medium text-terracotta hover:text-terracotta/80 underline underline-offset-2 min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
              >
                See all
              </button>
            </div>

            <div className="divide-y divide-rule border-b border-rule">
              {recentApplications.map((app) => {
                const title = app.jobTitle.trim() || 'Untitled role';
                const company = app.companyName.trim() || 'Company not stated';
                const formattedApplied = formatShortDate(app.dateApplied);
                const formattedDeadline = formatShortDate(app.deadline);
                const platformText = app.appliedVia.trim();

                let appliedLine = '';
                if (platformText && formattedApplied) {
                  appliedLine = `${platformText} · Applied ${formattedApplied}`;
                } else if (platformText) {
                  appliedLine = platformText;
                } else if (formattedApplied) {
                  appliedLine = `Applied ${formattedApplied}`;
                } else {
                  appliedLine = 'Applied';
                }

                return (
                  <div
                    key={app.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectApplication(app)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectApplication(app);
                      }
                    }}
                    className="py-3.5 hover:bg-paper-light/70 active:bg-paper-light/80 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-[15px] leading-snug text-ink min-w-0 break-words">
                        {title}
                      </span>
                      <span
                        className={`shrink-0 text-[11px] font-medium uppercase tracking-[0.07em] leading-none ${getStatusColorClass(app.status)}`}
                      >
                        {app.status}
                      </span>
                    </div>

                    <p className="mt-0.5 text-sm text-ink/80 truncate">
                      {company}
                    </p>

                    <p className="mt-1 text-xs leading-snug tabular-nums">
                      {app.applied ? (
                        <span className="text-muted">{appliedLine}</span>
                      ) : formattedDeadline ? (
                        <span className="text-terracotta">
                          Deadline {formattedDeadline}
                        </span>
                      ) : (
                        <span className="text-muted">No deadline stated</span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

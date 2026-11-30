import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  formatShortDate,
  getLocalTodayDateString,
  isWithinNextSevenDays,
} from '../lib/dateUtils';
import {
  APPLIED_APPLICATION_STATUSES,
  APPLICATION_STATUSES,
  REPLY_STATUSES,
  subscribeToApplications,
  updateApplicationStatus,
  type ApplicationRecord,
  type ApplicationStatus,
} from '../lib/firebase';

type AppliedSwitch = 'all' | 'applied' | 'not-applied';
type SortOption = 'date-newest' | 'deadline-soonest' | 'company-az';

interface ApplicationsPageProps {
  onOpenAdd: () => void;
  onSelectApplication: (application: ApplicationRecord) => void;
  confirmationMessage?: string | null;
  onDismissConfirmation?: () => void;
}

interface PlatformReplyStat {
  key: string;
  label: string;
  appliedCount: number;
  replyCount: number;
}

interface ActiveFilterChip {
  id: string;
  label: string;
  onClear: () => void;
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

function normalizePlatform(raw: string): { key: string; cleaned: string } {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  return {
    key: cleaned.toLowerCase(),
    cleaned,
  };
}

function getTimestampMillis(
  ts: { toMillis: () => number } | null | undefined
): number {
  return ts ? ts.toMillis() : Number.MAX_SAFE_INTEGER;
}

function computeRepliesByPlatform(
  applications: ApplicationRecord[]
): PlatformReplyStat[] {
  const appliedWithPlatform = applications
    .filter((app) => app.applied && app.appliedVia.trim().length > 0)
    .sort((a, b) => {
      const createdDiff =
        getTimestampMillis(a.createdAt) - getTimestampMillis(b.createdAt);
      if (createdDiff !== 0) return createdDiff;

      const histA = a.statusHistory[0]?.date;
      const histB = b.statusHistory[0]?.date;
      const histDiff = getTimestampMillis(histA) - getTimestampMillis(histB);
      if (histDiff !== 0) return histDiff;

      if (a.dateApplied !== b.dateApplied) {
        if (!a.dateApplied) return 1;
        if (!b.dateApplied) return -1;
        return a.dateApplied.localeCompare(b.dateApplied);
      }

      return a.id.localeCompare(b.id);
    });

  const statsMap = new Map<string, PlatformReplyStat>();

  for (const app of appliedWithPlatform) {
    const { key, cleaned } = normalizePlatform(app.appliedVia);
    if (!key) continue;

    let entry = statsMap.get(key);
    if (!entry) {
      entry = {
        key,
        label: cleaned,
        appliedCount: 0,
        replyCount: 0,
      };
      statsMap.set(key, entry);
    }
    entry.appliedCount += 1;
    if (REPLY_STATUSES.has(app.status)) {
      entry.replyCount += 1;
    }
  }

  return Array.from(statsMap.values()).sort(
    (a, b) =>
      b.appliedCount - a.appliedCount ||
      b.replyCount - a.replyCount ||
      a.label.localeCompare(b.label)
  );
}

interface StatusSelectProps {
  application: ApplicationRecord;
  updating: boolean;
  onChangeStatus: (
    application: ApplicationRecord,
    nextStatus: ApplicationStatus
  ) => void;
  align?: 'left' | 'right';
}

function StatusSelect({
  application,
  updating,
  onChangeStatus,
  align = 'left',
}: StatusSelectProps) {
  const options = application.applied
    ? APPLIED_APPLICATION_STATUSES
    : APPLICATION_STATUSES;
  const colorClass = getStatusColorClass(application.status);

  return (
    <div
      className={`relative inline-flex items-center min-h-[44px] max-w-full rounded-[3px] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-terracotta ${
        align === 'right' ? 'justify-end' : 'justify-start'
      }`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-center gap-1 py-1.5 text-[11px] font-medium uppercase tracking-[0.07em] leading-none pointer-events-none ${colorClass} ${
          updating ? 'opacity-60' : ''
        }`}
      >
        <span>{updating ? 'Updating…' : application.status}</span>
        <svg
          viewBox="0 0 12 12"
          className="w-3 h-3 shrink-0 opacity-70"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 4.5 6 7.5 9 4.5" />
        </svg>
      </span>
      <select
        aria-label={`Status for ${application.jobTitle || application.companyName || 'application'}`}
        value={application.status}
        disabled={updating}
        onChange={(e) =>
          onChangeStatus(application, e.target.value as ApplicationStatus)
        }
        className="absolute inset-0 w-full h-full opacity-0 text-base cursor-pointer disabled:cursor-not-allowed"
      >
        {options.map((status) => (
          <option
            key={status}
            value={status}
            className="bg-paper-light text-ink normal-case text-base font-normal tracking-normal"
          >
            {status}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ApplicationsPage({
  onOpenAdd,
  onSelectApplication,
  confirmationMessage,
  onDismissConfirmation,
}: ApplicationsPageProps) {
  const { user, recordActivity } = useFirebase();

  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [appliedSwitch, setAppliedSwitch] = useState<AppliedSwitch>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | ApplicationStatus>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deadlineSoon, setDeadlineSoon] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('date-newest');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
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
          "We couldn't load your applications just now. Check your connection and refresh."
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = (msg: string) => {
    setNoticeMessage(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeMessage(null);
      noticeTimerRef.current = null;
    }, 5000);
  };

  const handleStatusChange = async (
    application: ApplicationRecord,
    nextStatus: ApplicationStatus
  ) => {
    if (!user || nextStatus === application.status) return;
    if (application.applied && nextStatus === 'Not applied') return;

    setUpdateError(null);
    setUpdatingIds((prev) => ({ ...prev, [application.id]: true }));
    try {
      const today = getLocalTodayDateString();
      const { markedAppliedToday } = await updateApplicationStatus(
        user.uid,
        application,
        nextStatus,
        today
      );
      recordActivity();
      if (markedAppliedToday) {
        showNotice('Marked as applied today.');
      }
    } catch {
      setUpdateError(
        "We couldn't update that status just now. Try again in a moment."
      );
    } finally {
      setUpdatingIds((prev) => {
        const next = { ...prev };
        delete next[application.id];
        return next;
      });
    }
  };

  const repliesByPlatform = useMemo(
    () => computeRepliesByPlatform(applications),
    [applications]
  );

  const todayStr = getLocalTodayDateString();

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const platformQ = platformFilter.trim().toLowerCase();

    const filtered = applications.filter((app) => {
      if (appliedSwitch === 'applied' && !app.applied) return false;
      if (appliedSwitch === 'not-applied' && app.applied) return false;

      if (q) {
        const matchesTitle = app.jobTitle.toLowerCase().includes(q);
        const matchesCompany = app.companyName.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCompany) return false;
      }

      if (platformQ) {
        if (!app.appliedVia.toLowerCase().includes(platformQ)) return false;
      }

      if (statusFilter && app.status !== statusFilter) return false;

      if (dateFrom) {
        if (!app.dateApplied || app.dateApplied < dateFrom) return false;
      }

      if (dateTo) {
        if (!app.dateApplied || app.dateApplied > dateTo) return false;
      }

      if (deadlineSoon) {
        if (!isWithinNextSevenDays(app.deadline, todayStr)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'date-newest') {
        if (a.dateApplied && b.dateApplied) {
          const dateDiff = b.dateApplied.localeCompare(a.dateApplied);
          if (dateDiff !== 0) return dateDiff;
        } else if (a.dateApplied && !b.dateApplied) {
          return -1;
        } else if (!a.dateApplied && b.dateApplied) {
          return 1;
        }
        const createdA = a.createdAt ? a.createdAt.toMillis() : 0;
        const createdB = b.createdAt ? b.createdAt.toMillis() : 0;
        return createdB - createdA;
      }

      if (sortBy === 'deadline-soonest') {
        if (a.deadline && b.deadline) {
          const deadlineDiff = a.deadline.localeCompare(b.deadline);
          if (deadlineDiff !== 0) return deadlineDiff;
        } else if (a.deadline && !b.deadline) {
          return -1;
        } else if (!a.deadline && b.deadline) {
          return 1;
        }
        return (a.companyName || a.jobTitle).localeCompare(
          b.companyName || b.jobTitle,
          undefined,
          { sensitivity: 'base' }
        );
      }

      const compA = a.companyName.trim();
      const compB = b.companyName.trim();
      if (compA && !compB) return -1;
      if (!compA && compB) return 1;
      const compDiff = compA.localeCompare(compB, undefined, {
        sensitivity: 'base',
      });
      if (compDiff !== 0) return compDiff;
      return a.jobTitle.localeCompare(b.jobTitle, undefined, {
        sensitivity: 'base',
      });
    });
  }, [
    applications,
    appliedSwitch,
    searchQuery,
    platformFilter,
    statusFilter,
    dateFrom,
    dateTo,
    deadlineSoon,
    sortBy,
    todayStr,
  ]);

  const activeChips: ActiveFilterChip[] = [];
  if (appliedSwitch === 'applied') {
    activeChips.push({
      id: 'switch',
      label: 'Applied',
      onClear: () => setAppliedSwitch('all'),
    });
  } else if (appliedSwitch === 'not-applied') {
    activeChips.push({
      id: 'switch',
      label: 'Not applied',
      onClear: () => setAppliedSwitch('all'),
    });
  }
  if (searchQuery.trim()) {
    activeChips.push({
      id: 'search',
      label: `Search: ${searchQuery.trim()}`,
      onClear: () => setSearchQuery(''),
    });
  }
  if (platformFilter.trim()) {
    activeChips.push({
      id: 'platform',
      label: `Platform: ${platformFilter.trim()}`,
      onClear: () => setPlatformFilter(''),
    });
  }
  if (statusFilter) {
    activeChips.push({
      id: 'status',
      label: `Status: ${statusFilter}`,
      onClear: () => setStatusFilter(''),
    });
  }
  if (dateFrom) {
    activeChips.push({
      id: 'dateFrom',
      label: `From: ${formatShortDate(dateFrom) || dateFrom}`,
      onClear: () => setDateFrom(''),
    });
  }
  if (dateTo) {
    activeChips.push({
      id: 'dateTo',
      label: `To: ${formatShortDate(dateTo) || dateTo}`,
      onClear: () => setDateTo(''),
    });
  }
  if (deadlineSoon) {
    activeChips.push({
      id: 'deadlineSoon',
      label: 'Deadline soon',
      onClear: () => setDeadlineSoon(false),
    });
  }

  const secondaryFilterCount =
    (platformFilter.trim() ? 1 : 0) +
    (statusFilter ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0) +
    (deadlineSoon ? 1 : 0);

  const handleClearAllFilters = () => {
    setAppliedSwitch('all');
    setSearchQuery('');
    setPlatformFilter('');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setDeadlineSoon(false);
  };

  const controlInputClass =
    'w-full min-h-[44px] px-3 py-2 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base md:text-sm text-ink placeholder:text-muted/70 transition-colors';

  return (
    <div>
      <PageHeader title="Applications" />

      {(noticeMessage || confirmationMessage) && (
        <div
          role="status"
          className="mb-6 bg-paper-light border border-rule rounded-[3px] px-4 py-3 flex items-center justify-between gap-4 text-sm text-ink"
        >
          <span>{noticeMessage || confirmationMessage}</span>
          <button
            type="button"
            onClick={() => {
              if (noticeMessage) {
                setNoticeMessage(null);
              } else {
                onDismissConfirmation?.();
              }
            }}
            aria-label="Dismiss message"
            className="text-muted hover:text-ink text-xs underline underline-offset-2 min-h-[44px] inline-flex items-center px-1 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {updateError && (
        <div
          role="alert"
          className="mb-6 bg-paper-light border border-terracotta/50 rounded-[3px] px-4 py-3 text-sm text-terracotta"
        >
          {updateError}
        </div>
      )}

      {loading ? (
        <div className="py-10 border-b border-rule">
          <p role="status" className="text-[15px] text-muted">
            Opening your journal...
          </p>
        </div>
      ) : loadError ? (
        <div className="py-10 border-b border-rule">
          <p role="alert" className="text-[15px] text-terracotta">
            {loadError}
          </p>
        </div>
      ) : applications.length === 0 ? (
        <section aria-label="Empty journal" className="py-10 border-b border-rule">
          <p className="font-serif text-xl font-normal text-ink">
            Nothing here yet. Add your first job.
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
        <div className="space-y-6">
          {/* Top Switch (All / Applied / Not applied) + Sort */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div
              role="radiogroup"
              aria-label="Application status view"
              className="inline-grid grid-cols-3 p-0.5 bg-paper-light border border-rule rounded-[3px] w-full sm:w-auto"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'applied', label: 'Applied' },
                  { id: 'not-applied', label: 'Not applied' },
                ] as const
              ).map((option) => {
                const selected = appliedSwitch === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAppliedSwitch(option.id)}
                    className={`min-h-[44px] px-2 sm:px-4 text-sm rounded-[2px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta ${
                      selected
                        ? 'bg-terracotta text-paper-light font-medium'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 sm:w-auto min-w-0">
              <label
                htmlFor="applications-sort"
                className="text-xs text-muted whitespace-nowrap shrink-0"
              >
                Sort by
              </label>
              <select
                id="applications-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="flex-1 min-w-0 sm:flex-none min-h-[44px] px-3 py-2 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base md:text-sm text-ink cursor-pointer"
              >
                <option value="date-newest">Date applied (newest first)</option>
                <option value="deadline-soonest">
                  Deadline (soonest first)
                </option>
                <option value="company-az">Company name (A to Z)</option>
              </select>
            </div>
          </div>

          {/* Search and Filters */}
          <section aria-label="Search and filter applications" className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <label htmlFor="applications-search" className="sr-only">
                  Search company or job title
                </label>
                <input
                  id="applications-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search company or job title…"
                  className={controlInputClass}
                />
              </div>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                aria-expanded={mobileFiltersOpen}
                aria-controls="applications-filter-panel"
                className={`md:hidden inline-flex items-center justify-center min-h-[44px] px-3.5 border rounded-[3px] text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
                  mobileFiltersOpen || secondaryFilterCount > 0
                    ? 'border-ink bg-paper-light text-ink'
                    : 'border-rule bg-paper-light text-muted hover:text-ink'
                }`}
              >
                Filters
                {secondaryFilterCount > 0 ? ` (${secondaryFilterCount})` : ''}
              </button>
            </div>

            <div
              id="applications-filter-panel"
              className={`${
                mobileFiltersOpen ? 'grid' : 'hidden'
              } md:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.1fr_1fr_0.95fr_0.95fr_auto] gap-3 pt-1 items-end`}
            >
              <div>
                <label
                  htmlFor="filter-platform"
                  className="block text-xs text-muted mb-1"
                >
                  Platform
                </label>
                <input
                  id="filter-platform"
                  type="text"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  placeholder="LinkedIn, Email…"
                  className={controlInputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="filter-status"
                  className="block text-xs text-muted mb-1"
                >
                  Status
                </label>
                <select
                  id="filter-status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as '' | ApplicationStatus)
                  }
                  className={`${controlInputClass} cursor-pointer`}
                >
                  <option value="">All statuses</option>
                  {APPLICATION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-date-from"
                  className="block text-xs text-muted mb-1"
                >
                  Applied from
                </label>
                <input
                  id="filter-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={controlInputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="filter-date-to"
                  className="block text-xs text-muted mb-1"
                >
                  Applied to
                </label>
                <input
                  id="filter-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={controlInputClass}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={deadlineSoon}
                  onClick={() => setDeadlineSoon((prev) => !prev)}
                  className={`w-full lg:w-auto inline-flex items-center justify-center min-h-[44px] px-3.5 border rounded-[3px] text-sm whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta ${
                    deadlineSoon
                      ? 'border-terracotta bg-terracotta text-paper-light font-medium'
                      : 'border-rule bg-paper-light text-ink hover:border-ink/60'
                  }`}
                >
                  Deadline soon
                </button>
              </div>
            </div>

            {/* Active filter chips + Clear all */}
            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onClear}
                    aria-label={`Remove ${chip.label} filter`}
                    className="inline-flex items-center gap-2 min-h-[44px] md:min-h-[32px] px-3 py-1 bg-paper-light border border-rule hover:border-ink/60 rounded-[3px] text-xs text-ink cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-terracotta"
                  >
                    <span>{chip.label}</span>
                    <span aria-hidden="true" className="text-muted">
                      &times;
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="inline-flex items-center min-h-[44px] md:min-h-[32px] text-xs text-muted hover:text-terracotta underline underline-offset-2 px-2 py-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-terracotta rounded-[2px]"
                >
                  Clear all
                </button>
              </div>
            )}
          </section>

          {/* Replies by platform strip */}
          {repliesByPlatform.length > 0 && (
            <section
              aria-labelledby="replies-by-platform-heading"
              className="py-3.5 border-y border-rule"
            >
              <h2
                id="replies-by-platform-heading"
                className="font-sans text-[11px] font-medium uppercase tracking-[0.09em] text-muted mb-2.5"
              >
                REPLIES BY PLATFORM
              </h2>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {repliesByPlatform.map((item) => (
                  <div
                    key={item.key}
                    className="inline-flex items-baseline gap-2"
                  >
                    <span className="font-medium text-ink">{item.label}</span>
                    <span className="text-muted tabular-nums">
                      {item.appliedCount} applied &middot; {item.replyCount}{' '}
                      {item.replyCount === 1 ? 'reply' : 'replies'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Count line */}
          <div className="flex items-baseline justify-between">
            <p className="text-xs text-muted tabular-nums">
              Showing {filteredApplications.length} of {applications.length}
            </p>
          </div>

          {/* Filtered Empty State or Rows */}
          {filteredApplications.length === 0 ? (
            <div className="py-10 border-t border-b border-rule">
              <p className="text-[15px] text-muted">
                Nothing matches those filters.{' '}
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="inline-flex items-center min-h-[44px] text-terracotta hover:text-terracotta/80 underline underline-offset-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-terracotta rounded-[2px]"
                >
                  Clear all
                </button>
              </p>
            </div>
          ) : (
            <>
              {/* Mobile stacked rows (< md) */}
              <div
                aria-label="Applications list"
                className="md:hidden border-t border-b border-rule divide-y divide-rule"
              >
                {filteredApplications.map((app) => {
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
                      className="py-3.5 active:bg-paper-light/80 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                    >
                      {/* Line 1: bold job title on left, small uppercase status on right */}
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-[15px] leading-snug text-ink min-w-0 break-words">
                          {title}
                        </span>
                        <div className="shrink-0">
                          <StatusSelect
                            application={app}
                            updating={Boolean(updatingIds[app.id])}
                            onChangeStatus={handleStatusChange}
                            align="right"
                          />
                        </div>
                      </div>

                      {/* Line 2: company name */}
                      <p className="mt-0.5 text-sm text-ink/80 truncate">
                        {company}
                      </p>

                      {/* Line 3: platform + date applied OR deadline */}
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

              {/* Desktop full-width table (>= md) */}
              <div className="hidden md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-rule text-xs font-medium text-muted">
                      <th scope="col" className="pb-2.5 pr-4 font-medium w-[30%]">
                        Job
                      </th>
                      <th scope="col" className="pb-2.5 pr-4 font-medium w-[24%]">
                        Company
                      </th>
                      <th scope="col" className="pb-2.5 pr-4 font-medium w-[15%]">
                        Applied via
                      </th>
                      <th scope="col" className="pb-2.5 pr-4 font-medium w-[13%]">
                        Date applied
                      </th>
                      <th scope="col" className="pb-2.5 font-medium w-[18%]">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule border-b border-rule">
                    {filteredApplications.map((app) => {
                      const title = app.jobTitle.trim() || 'Untitled role';
                      const company =
                        app.companyName.trim() || 'Company not stated';
                      const formattedApplied = formatShortDate(app.dateApplied);
                      const formattedDeadline = formatShortDate(app.deadline);

                      return (
                        <tr
                          key={app.id}
                          onClick={() => onSelectApplication(app)}
                          className="group hover:bg-paper-light/70 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 pr-4 align-top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectApplication(app);
                              }}
                              className="text-left font-medium text-[15px] leading-snug text-ink group-hover:text-terracotta transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
                            >
                              {title}
                            </button>
                            {!app.applied && (
                              <p className="mt-0.5 text-xs tabular-nums">
                                {formattedDeadline ? (
                                  <span className="text-terracotta">
                                    Deadline {formattedDeadline}
                                  </span>
                                ) : (
                                  <span className="text-muted">
                                    No deadline stated
                                  </span>
                                )}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 align-top text-sm text-ink/85">
                            {company}
                          </td>
                          <td className="py-3.5 pr-4 align-top text-sm text-muted">
                            {app.applied
                              ? app.appliedVia.trim() || '—'
                              : '—'}
                          </td>
                          <td className="py-3.5 pr-4 align-top text-sm text-muted tabular-nums whitespace-nowrap">
                            {app.applied ? formattedApplied || '—' : '—'}
                          </td>
                          <td className="py-2.5 align-top whitespace-nowrap">
                            <StatusSelect
                              application={app}
                              updating={Boolean(updatingIds[app.id])}
                              onChangeStatus={handleStatusChange}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  formatLocalDateToYmd,
  formatShortDate,
  getLocalTodayDateString,
} from '../lib/dateUtils';
import {
  APPLIED_APPLICATION_STATUSES,
  APPLICATION_STATUSES,
  deleteApplication,
  subscribeToApplication,
  updateApplicationDetails,
  updateApplicationStatus,
  type ApplicationRecord,
  type ApplicationStatus,
  type JobType,
} from '../lib/firebase';

interface ApplicationDetailPageProps {
  applicationId: string;
  onBack: () => void;
  onDeleted: () => void;
  onDirtyChange: (isDirty: boolean) => void;
  onCompanyNameChange: (companyName: string) => void;
}

interface DraftFields {
  dateApplied: string;
  appliedVia: string;
  deadline: string;
  contactPerson: string;
  companyName: string;
  jobTitle: string;
  location: string;
  salary: string;
  yearsOfExperience: string;
  keySkillsText: string;
  jobType: JobType;
  applicationLink: string;
  notes: string;
}

type EditableFieldKey =
  | 'dateApplied'
  | 'appliedVia'
  | 'deadline'
  | 'contactPerson'
  | 'companyName'
  | 'jobTitle'
  | 'location'
  | 'salary'
  | 'yearsOfExperience'
  | 'keySkills'
  | 'jobType'
  | 'applicationLink';

const JOB_TYPE_OPTIONS: Array<{ value: JobType; label: string }> = [
  { value: 'Remote', label: 'Remote' },
  { value: 'Hybrid', label: 'Hybrid' },
  { value: 'On-site', label: 'On-site' },
  { value: '', label: 'Not stated' },
];

const MAX_TEXT_LENGTH = 300;
const MAX_NOTES_LENGTH = 5000;
const NOTES_COUNTER_THRESHOLD = 4200;

function draftFromApplication(app: ApplicationRecord): DraftFields {
  return {
    dateApplied: app.applied ? app.dateApplied : '',
    appliedVia: app.applied ? app.appliedVia : '',
    deadline: app.deadline,
    contactPerson: app.contactPerson,
    companyName: app.companyName,
    jobTitle: app.jobTitle,
    location: app.location,
    salary: app.salary,
    yearsOfExperience: app.yearsOfExperience,
    keySkillsText: app.keySkills.join(', '),
    jobType: app.jobType,
    applicationLink: app.applicationLink,
    notes: app.notes,
  };
}

function parseSkillsText(text: string): string[] {
  return text
    .split(',')
    .map((skill) => skill.trim().slice(0, 100))
    .filter((skill) => skill.length > 0)
    .slice(0, 50);
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function getSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^www\./i.test(trimmed)
      ? `https://${trimmed}`
      : null;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatLinkDisplay(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export function ApplicationDetailPage({
  applicationId,
  onBack,
  onDeleted,
  onDirtyChange,
  onCompanyNameChange,
}: ApplicationDetailPageProps) {
  const { user, recordActivity } = useFirebase();

  const [application, setApplication] = useState<ApplicationRecord | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [draft, setDraft] = useState<DraftFields | null>(null);
  const [editingField, setEditingField] = useState<EditableFieldKey | null>(
    null
  );

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [descriptionClamped, setDescriptionClamped] = useState(false);
  const descriptionRef = useRef<HTMLParagraphElement>(null);

  const initializedIdRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);
  const deletingRef = useRef(false);
  const prevAppliedRef = useRef<boolean | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    initializedIdRef.current = null;
    prevAppliedRef.current = null;
    deletingRef.current = false;
    setApplication(null);
    setDraft(null);
    setEditingField(null);
    setStatusMenuOpen(false);
    setDeleteConfirmOpen(false);
    setDescriptionExpanded(false);
    setNoticeMessage(null);
    setErrorMessage(null);
    setLoadError(null);

    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const unsubscribe = subscribeToApplication(
      user.uid,
      applicationId,
      (docData) => {
        if (deletingRef.current) return;

        setLoading(false);
        setLoadError(null);

        if (!docData) {
          setApplication(null);
          setDraft(null);
          initializedIdRef.current = null;
          return;
        }

        const transitionedToApplied =
          prevAppliedRef.current === false && docData.applied === true;
        prevAppliedRef.current = docData.applied;

        setApplication(docData);

        if (initializedIdRef.current !== docData.id) {
          initializedIdRef.current = docData.id;
          setDraft(draftFromApplication(docData));
        } else if (!isDirtyRef.current) {
          setDraft(draftFromApplication(docData));
        } else if (transitionedToApplied) {
          setDraft((prev) =>
            prev
              ? {
                  ...prev,
                  dateApplied: docData.dateApplied,
                  appliedVia: docData.appliedVia,
                }
              : draftFromApplication(docData)
          );
        }
      },
      () => {
        if (deletingRef.current) return;
        setLoading(false);
        setLoadError(
          "We couldn't load that application just now. Check your connection and try again."
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user, applicationId]);

  useEffect(() => {
    onCompanyNameChange(application?.companyName.trim() ?? '');
  }, [application?.companyName, onCompanyNameChange]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      onDirtyChange(false);
      onCompanyNameChange('');
    };
  }, [onDirtyChange, onCompanyNameChange]);

  const isDirty = useMemo(() => {
    if (!application || !draft) return false;

    const currentSkills = parseSkillsText(draft.keySkillsText);
    const savedSkills = application.keySkills
      .map((s) => s.trim().slice(0, 100))
      .filter((s) => s.length > 0)
      .slice(0, 50);

    const draftDateApplied = application.applied ? draft.dateApplied.trim() : '';
    const savedDateApplied = application.applied
      ? application.dateApplied.trim()
      : '';
    const draftAppliedVia = application.applied ? draft.appliedVia.trim() : '';
    const savedAppliedVia = application.applied
      ? application.appliedVia.trim()
      : '';

    return (
      draftDateApplied !== savedDateApplied ||
      draftAppliedVia !== savedAppliedVia ||
      draft.deadline.trim() !== application.deadline.trim() ||
      draft.contactPerson.trim() !== application.contactPerson.trim() ||
      draft.companyName.trim() !== application.companyName.trim() ||
      draft.jobTitle.trim() !== application.jobTitle.trim() ||
      draft.location.trim() !== application.location.trim() ||
      draft.salary.trim() !== application.salary.trim() ||
      draft.yearsOfExperience.trim() !== application.yearsOfExperience.trim() ||
      !arraysEqual(currentSkills, savedSkills) ||
      draft.jobType !== application.jobType ||
      draft.applicationLink.trim() !== application.applicationLink.trim() ||
      draft.notes !== application.notes
    );
  }, [application, draft]);

  useEffect(() => {
    isDirtyRef.current = isDirty;
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  useEffect(() => {
    if (!application || descriptionExpanded) return;
    const checkOverflow = () => {
      const el = descriptionRef.current;
      if (!el) return;
      const isOverflowing = el.scrollHeight > el.clientHeight + 2;
      setDescriptionClamped(isOverflowing);
    };
    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => {
      window.removeEventListener('resize', checkOverflow);
    };
  }, [application?.jobDescription, descriptionExpanded]);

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

  const handleStatusSelect = async (nextStatus: ApplicationStatus) => {
    if (!user || !application || statusUpdating) return;
    setStatusMenuOpen(false);
    if (nextStatus === application.status) return;
    if (application.applied && nextStatus === 'Not applied') return;

    setErrorMessage(null);
    setStatusUpdating(true);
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
      setErrorMessage(
        "We couldn't update that status just now. Try again in a moment."
      );
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleMarkAsApplied = async () => {
    if (!user || !application || application.applied || statusUpdating) return;
    setStatusMenuOpen(false);
    setErrorMessage(null);
    setStatusUpdating(true);
    try {
      const today = getLocalTodayDateString();
      await updateApplicationStatus(user.uid, application, 'Pending', today);
      recordActivity();
      showNotice('Marked as applied today.');
    } catch {
      setErrorMessage(
        "We couldn't mark this as applied just now. Try again in a moment."
      );
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleSaveChanges = async () => {
    if (!user || !application || !draft || saving) return;
    setErrorMessage(null);

    const trimmedCompany = draft.companyName.trim();
    const trimmedTitle = draft.jobTitle.trim();
    if (!trimmedCompany && !trimmedTitle) {
      setErrorMessage('Keep a company name or a job title.');
      return;
    }

    setSaving(true);
    setEditingField(null);
    try {
      await updateApplicationDetails(user.uid, application, {
        companyName: trimmedCompany,
        jobTitle: trimmedTitle,
        location: draft.location,
        salary: draft.salary,
        yearsOfExperience: draft.yearsOfExperience,
        keySkills: parseSkillsText(draft.keySkillsText),
        jobType: draft.jobType,
        applicationLink: draft.applicationLink,
        appliedVia: application.applied ? draft.appliedVia : '',
        dateApplied: application.applied ? draft.dateApplied : '',
        deadline: draft.deadline,
        contactPerson: draft.contactPerson,
        notes: draft.notes,
      });
      isDirtyRef.current = false;
      onDirtyChange(false);
      recordActivity();
      showNotice('Saved.');
    } catch {
      setErrorMessage(
        "We couldn't save your changes just now. Check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !application || deleting) return;
    setDeleting(true);
    deletingRef.current = true;
    setErrorMessage(null);
    try {
      await deleteApplication(user.uid, application.id);
      isDirtyRef.current = false;
      onDirtyChange(false);
      recordActivity();
      onDeleted();
    } catch {
      deletingRef.current = false;
      setDeleting(false);
      setDeleteConfirmOpen(false);
      setErrorMessage(
        "We couldn't delete this application just now. Try again in a moment."
      );
    }
  };

  if (loading) {
    return (
      <div className="max-w-[720px] mx-auto">
        <div className="flex items-center justify-between gap-4 pb-3">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-terracotta hover:text-terracotta/80 transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            <span aria-hidden="true">&larr;</span>
            <span>Back to applications</span>
          </button>
        </div>
        <div aria-hidden="true">
          <div className="h-[2px] w-full bg-ink" />
          <div className="mt-[3px] h-[1px] w-full bg-rule" />
        </div>
        <p role="status" className="mt-8 text-[15px] text-muted">
          Opening your journal...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-[720px] mx-auto">
        <div className="flex items-center justify-between gap-4 pb-3">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-terracotta hover:text-terracotta/80 transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            <span aria-hidden="true">&larr;</span>
            <span>Back to applications</span>
          </button>
        </div>
        <div aria-hidden="true">
          <div className="h-[2px] w-full bg-ink" />
          <div className="mt-[3px] h-[1px] w-full bg-rule" />
        </div>
        <p role="alert" className="mt-8 text-[15px] text-terracotta">
          {loadError}
        </p>
      </div>
    );
  }

  if (!application || !draft) {
    return (
      <div className="max-w-[720px] mx-auto">
        <div className="flex items-center justify-between gap-4 pb-3">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-terracotta hover:text-terracotta/80 transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            <span aria-hidden="true">&larr;</span>
            <span>Back to applications</span>
          </button>
        </div>
        <div aria-hidden="true">
          <div className="h-[2px] w-full bg-ink" />
          <div className="mt-[3px] h-[1px] w-full bg-rule" />
        </div>
        <div className="mt-8 py-6 border-b border-rule">
          <p className="font-serif text-xl font-normal text-ink">
            We couldn&apos;t find that one.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={onBack}
              className="text-sm font-medium text-terracotta hover:text-terracotta/80 underline underline-offset-2 min-h-[44px] inline-flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
            >
              Back to applications
            </button>
          </div>
        </div>
      </div>
    );
  }

  const companyDisplay = draft.companyName.trim();
  const titleDisplay = draft.jobTitle.trim();
  const headingText = companyDisplay || titleDisplay || 'Untitled application';
  const subheadingText = companyDisplay ? titleDisplay : '';

  const metaParts = [
    draft.location.trim(),
    draft.jobType,
    draft.salary.trim(),
    draft.yearsOfExperience.trim(),
  ].filter((part) => part.length > 0);

  const statusOptions = application.applied
    ? APPLIED_APPLICATION_STATUSES
    : APPLICATION_STATUSES;

  const timelineEntries = application.statusHistory.map((entry, idx) => {
    const dateStr = formatShortDate(formatLocalDateToYmd(entry.date.toDate()));
    let label: string = entry.status;
    if (idx === 0) {
      if (entry.status === 'Pending') {
        label = 'Applied, pending';
      } else if (entry.status === 'Not applied') {
        label = 'Saved, not applied yet';
      }
    }
    return {
      key: `${idx}-${entry.status}-${entry.date.seconds}`,
      label,
      dateStr,
      isLatest: idx === application.statusHistory.length - 1,
    };
  });

  const safeLinkUrl = getSafeExternalUrl(draft.applicationLink);
  const inlineInputClass =
    'w-full min-w-0 min-h-[44px] px-3 py-1.5 bg-paper-light border border-ink/75 focus:border-ink focus:outline-none rounded-[3px] text-base text-ink placeholder:text-muted/70 text-right';

  const renderTextRow = (
    fieldKey: EditableFieldKey,
    label: string,
    draftKey: keyof DraftFields,
    options?: {
      emptyLabel?: string;
      emptyClassName?: string;
      placeholder?: string;
      inputType?: 'text' | 'url';
    }
  ) => {
    const isEditing = editingField === fieldKey;
    const rawValue = draft[draftKey];
    const trimmedValue = typeof rawValue === 'string' ? rawValue.trim() : '';
    const emptyLabel = options?.emptyLabel ?? 'Not stated';
    const emptyClassName = options?.emptyClassName ?? 'text-muted';

    return (
      <div className="py-2.5 grid grid-cols-[7.75rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] gap-3 sm:gap-6 items-center">
        <span className="text-sm text-muted leading-snug">{label}</span>
        {isEditing ? (
          <input
            type={options?.inputType ?? 'text'}
            autoFocus
            maxLength={draftKey === 'keySkillsText' ? undefined : MAX_TEXT_LENGTH}
            value={rawValue}
            placeholder={options?.placeholder ?? emptyLabel}
            onChange={(e) =>
              setDraft((prev) =>
                prev ? { ...prev, [draftKey]: e.target.value } : prev
              )
            }
            onBlur={() => setEditingField(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.currentTarget.blur();
              }
            }}
            aria-label={label}
            className={inlineInputClass}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingField(fieldKey)}
            className="w-full min-w-0 min-h-[44px] py-1.5 text-right text-[15px] leading-snug rounded-[3px] hover:bg-paper-light/80 transition-colors cursor-pointer px-2 -mr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta break-words"
          >
            {trimmedValue ? (
              <span className="text-ink">{trimmedValue}</span>
            ) : (
              <span className={emptyClassName}>{emptyLabel}</span>
            )}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-[720px] mx-auto">
      {/* 1. Header row + double rule */}
      <div className="flex items-center justify-between gap-4 pb-2.5">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-terracotta hover:text-terracotta/80 transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back to applications</span>
        </button>

        <button
          type="button"
          onClick={() => setDeleteConfirmOpen(true)}
          className="inline-flex items-center min-h-[44px] px-2 -mr-2 text-sm text-muted hover:text-terracotta transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          Delete
        </button>
      </div>
      <div className="mb-7" aria-hidden="true">
        <div className="h-[2px] w-full bg-ink" />
        <div className="mt-[3px] h-[1px] w-full bg-rule" />
      </div>

      {/* Inline status / save / error notices */}
      {noticeMessage && (
        <div
          role="status"
          className="mb-6 bg-paper-light border border-rule rounded-[3px] px-4 py-3 flex items-center justify-between gap-4 text-sm text-ink"
        >
          <span>{noticeMessage}</span>
          <button
            type="button"
            onClick={() => setNoticeMessage(null)}
            aria-label="Dismiss message"
            className="text-muted hover:text-ink text-xs underline underline-offset-2 min-h-[44px] inline-flex items-center px-1 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 bg-paper-light border border-terracotta/50 rounded-[3px] px-4 py-3 text-sm text-terracotta"
        >
          {errorMessage}
        </div>
      )}

      <div className="space-y-9">
        {/* 2. Company name, job title, and one muted meta line */}
        <header>
          <h1 className="font-serif text-[2rem] sm:text-[2.375rem] font-medium leading-[1.12] tracking-[-0.02em] text-ink [text-wrap:balance]">
            {headingText}
          </h1>
          {subheadingText && (
            <p className="mt-2 text-lg leading-snug text-ink/90">
              {subheadingText}
            </p>
          )}
          {metaParts.length > 0 && (
            <p className="mt-2.5 text-sm text-muted leading-relaxed">
              {metaParts.join(' · ')}
            </p>
          )}
        </header>

        {/* 3. STATUS + 4. Mark as applied */}
        <section aria-labelledby="detail-status-label" className="space-y-3">
          <h2
            id="detail-status-label"
            className="font-sans text-[11px] font-medium uppercase tracking-[0.09em] text-muted"
          >
            STATUS
          </h2>

          <div className="bg-terracotta text-paper-light rounded-[3px] px-4 py-3 flex items-center justify-between gap-4">
            <span className="text-[15px] font-medium leading-snug">
              {application.status}
            </span>
            <button
              type="button"
              disabled={statusUpdating}
              aria-expanded={statusMenuOpen}
              aria-controls="detail-status-choices"
              onClick={() => setStatusMenuOpen((prev) => !prev)}
              className="inline-flex items-center min-h-[44px] px-2 -mr-2 text-sm font-medium text-paper-light underline underline-offset-4 hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-light rounded-[2px]"
            >
              {statusUpdating ? 'Updating…' : statusMenuOpen ? 'Close' : 'Change'}
            </button>
          </div>

          {statusMenuOpen && (
            <div
              id="detail-status-choices"
              role="menu"
              aria-label="Choose status"
              className="bg-paper-light border border-rule rounded-[3px] divide-y divide-rule"
            >
              {statusOptions.map((option) => {
                const isCurrent = option === application.status;
                return (
                  <button
                    key={option}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isCurrent}
                    disabled={statusUpdating}
                    onClick={() => handleStatusSelect(option)}
                    className={`w-full min-h-[44px] px-4 py-2.5 text-left text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-terracotta ${
                      isCurrent
                        ? 'text-terracotta font-medium bg-paper/60'
                        : 'text-ink hover:bg-paper/60'
                    }`}
                  >
                    <span>{option}</span>
                    {isCurrent && (
                      <span className="text-xs text-terracotta">Current</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {!application.applied && (
            <div className="pt-1">
              <button
                type="button"
                disabled={statusUpdating}
                onClick={handleMarkAsApplied}
                className="w-full sm:w-auto inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                {statusUpdating ? 'Updating…' : 'Mark as applied'}
              </button>
            </div>
          )}
        </section>

        {/* 5. TIMELINE */}
        <section aria-labelledby="detail-timeline-heading">
          <h2
            id="detail-timeline-heading"
            className="font-serif text-xl font-medium text-ink pb-3 border-b border-rule"
          >
            Timeline
          </h2>

          {timelineEntries.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No updates recorded yet.</p>
          ) : (
            <ol className="mt-5 relative ml-2 border-l border-rule space-y-4">
              {timelineEntries.map((entry) => (
                <li key={entry.key} className="relative pl-6">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[5px] top-[6px] w-[9px] h-[9px] rounded-full ${
                      entry.isLatest
                        ? 'bg-terracotta'
                        : 'bg-paper border border-muted/80'
                    }`}
                  />
                  <div className="flex items-baseline justify-between gap-4">
                    <span
                      className={
                        entry.isLatest
                          ? 'text-[15px] font-semibold text-ink'
                          : 'text-[15px] text-ink/85'
                      }
                    >
                      {entry.label}
                    </span>
                    <span className="text-xs text-muted tabular-nums whitespace-nowrap shrink-0">
                      {entry.dateStr}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* 6. DETAILS */}
        <section aria-labelledby="detail-fields-heading">
          <h2
            id="detail-fields-heading"
            className="font-serif text-xl font-medium text-ink pb-3 border-b border-rule"
          >
            Details
          </h2>

          <div className="divide-y divide-rule border-b border-rule">
            {/* Date applied (only if applied) */}
            {application.applied && (
              <div className="py-2.5 grid grid-cols-[7.75rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] gap-3 sm:gap-6 items-center">
                <span className="text-sm text-muted leading-snug">
                  Date applied
                </span>
                {editingField === 'dateApplied' ? (
                  <div className="flex items-center justify-end gap-2 min-w-0">
                    <input
                      type="date"
                      autoFocus
                      value={draft.dateApplied}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, dateApplied: e.target.value } : prev
                        )
                      }
                      onBlur={() => setEditingField(null)}
                      aria-label="Date applied"
                      className="max-w-full min-w-0 min-h-[44px] px-3 py-1.5 bg-paper-light border border-ink/75 focus:border-ink focus:outline-none rounded-[3px] text-base text-ink"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('dateApplied')}
                    className="w-full min-w-0 min-h-[44px] py-1.5 text-right text-[15px] leading-snug rounded-[3px] hover:bg-paper-light/80 transition-colors cursor-pointer px-2 -mr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta tabular-nums"
                  >
                    {draft.dateApplied ? (
                      <span className="text-ink">
                        {formatShortDate(draft.dateApplied) || draft.dateApplied}
                      </span>
                    ) : (
                      <span className="text-muted">Not stated</span>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Applied via (only if applied; plain typed text box, never a dropdown) */}
            {application.applied &&
              renderTextRow('appliedVia', 'Applied via', 'appliedVia', {
                placeholder: 'LinkedIn, Indeed, Email…',
              })}

            {/* Deadline */}
            <div className="py-2.5 grid grid-cols-[7.75rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] gap-3 sm:gap-6 items-center">
              <span className="text-sm text-muted leading-snug">Deadline</span>
              {editingField === 'deadline' ? (
                <div className="flex flex-wrap items-center justify-end gap-2 min-w-0">
                  <input
                    type="date"
                    autoFocus
                    value={draft.deadline}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, deadline: e.target.value } : prev
                      )
                    }
                    onBlur={(e) => {
                      const nextTarget = e.relatedTarget as HTMLElement | null;
                      if (nextTarget?.dataset.deadlineAction === 'clear') {
                        return;
                      }
                      setEditingField(null);
                    }}
                    aria-label="Deadline"
                    className="max-w-full min-w-0 min-h-[44px] px-3 py-1.5 bg-paper-light border border-ink/75 focus:border-ink focus:outline-none rounded-[3px] text-base text-ink"
                  />
                  {draft.deadline && (
                    <button
                      type="button"
                      data-deadline-action="clear"
                      onClick={() => {
                        setDraft((prev) =>
                          prev ? { ...prev, deadline: '' } : prev
                        );
                        setEditingField(null);
                      }}
                      className="min-h-[44px] inline-flex items-center px-2 text-xs text-muted hover:text-ink underline underline-offset-2 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingField('deadline')}
                  className="w-full min-w-0 min-h-[44px] py-1.5 text-right text-[15px] leading-snug rounded-[3px] hover:bg-paper-light/80 transition-colors cursor-pointer px-2 -mr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta tabular-nums"
                >
                  {draft.deadline ? (
                    <span className="text-ink">
                      {formatShortDate(draft.deadline) || draft.deadline}
                    </span>
                  ) : (
                    <span className="text-muted">Not stated</span>
                  )}
                </button>
              )}
            </div>

            {/* Contact person */}
            {renderTextRow('contactPerson', 'Contact person', 'contactPerson', {
              emptyLabel: 'Add a name',
              emptyClassName: 'text-terracotta',
              placeholder: 'Recruiter or hiring manager',
            })}

            {/* Company */}
            {renderTextRow('companyName', 'Company', 'companyName')}

            {/* Job title */}
            {renderTextRow('jobTitle', 'Job title', 'jobTitle')}

            {/* Location */}
            {renderTextRow('location', 'Location', 'location')}

            {/* Salary */}
            {renderTextRow('salary', 'Salary', 'salary')}

            {/* Years of experience */}
            {renderTextRow(
              'yearsOfExperience',
              'Years of experience',
              'yearsOfExperience'
            )}

            {/* Key skills */}
            {renderTextRow('keySkills', 'Key skills', 'keySkillsText', {
              placeholder: 'Comma-separated, e.g. SQL, React',
            })}

            {/* Job type */}
            <div className="py-2.5 grid grid-cols-[7.75rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] gap-3 sm:gap-6 items-center">
              <span className="text-sm text-muted leading-snug">Job type</span>
              {editingField === 'jobType' ? (
                <div
                  role="radiogroup"
                  aria-label="Job type"
                  className="flex flex-wrap justify-end gap-1.5"
                >
                  {JOB_TYPE_OPTIONS.map((opt) => {
                    const selected = draft.jobType === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setDraft((prev) =>
                            prev ? { ...prev, jobType: opt.value } : prev
                          );
                          setEditingField(null);
                        }}
                        className={`min-h-[44px] px-3 py-1.5 text-sm rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta ${
                          selected
                            ? 'border-terracotta bg-terracotta text-paper-light font-medium'
                            : 'border-rule bg-paper-light text-ink hover:border-ink/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingField('jobType')}
                  className="w-full min-w-0 min-h-[44px] py-1.5 text-right text-[15px] leading-snug rounded-[3px] hover:bg-paper-light/80 transition-colors cursor-pointer px-2 -mr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                >
                  {draft.jobType ? (
                    <span className="text-ink">{draft.jobType}</span>
                  ) : (
                    <span className="text-muted">Not stated</span>
                  )}
                </button>
              )}
            </div>

            {/* Application link */}
            <div className="py-2.5 grid grid-cols-[7.75rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] gap-3 sm:gap-6 items-center">
              <span className="text-sm text-muted leading-snug">
                Application link
              </span>
              {editingField === 'applicationLink' ? (
                <input
                  type="url"
                  autoFocus
                  maxLength={MAX_TEXT_LENGTH}
                  value={draft.applicationLink}
                  placeholder="https://…"
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev
                        ? { ...prev, applicationLink: e.target.value }
                        : prev
                    )
                  }
                  onBlur={() => setEditingField(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="Application link"
                  className={inlineInputClass}
                />
              ) : draft.applicationLink.trim() ? (
                <div className="flex items-center justify-end gap-2 min-h-[44px] min-w-0">
                  {safeLinkUrl ? (
                    <a
                      href={safeLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[15px] text-terracotta hover:text-terracotta/80 underline underline-offset-2 truncate min-w-0 py-2"
                    >
                      {formatLinkDisplay(draft.applicationLink)}
                    </a>
                  ) : (
                    <span className="text-[15px] text-ink truncate min-w-0">
                      {draft.applicationLink.trim()}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingField('applicationLink')}
                    className="inline-flex items-center min-h-[44px] text-xs text-muted hover:text-ink underline underline-offset-2 px-2 -mr-2 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-terracotta rounded-[2px]"
                  >
                    Edit
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingField('applicationLink')}
                  className="w-full min-w-0 min-h-[44px] py-1.5 text-right text-[15px] leading-snug rounded-[3px] hover:bg-paper-light/80 transition-colors cursor-pointer px-2 -mr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                >
                  <span className="text-muted">Not stated</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 7. NOTES */}
        <section aria-labelledby="detail-notes-heading">
          <div className="flex items-baseline justify-between gap-4 pb-3">
            <h2
              id="detail-notes-heading"
              className="font-serif text-xl font-medium text-ink"
            >
              Notes
            </h2>
            {draft.notes.length >= NOTES_COUNTER_THRESHOLD && (
              <span
                className={`text-xs tabular-nums ${
                  draft.notes.length >= MAX_NOTES_LENGTH - 150
                    ? 'text-terracotta'
                    : 'text-muted'
                }`}
              >
                {draft.notes.length.toLocaleString()} /{' '}
                {MAX_NOTES_LENGTH.toLocaleString()}
              </span>
            )}
          </div>
          <label htmlFor="detail-notes-textarea" className="sr-only">
            Notes
          </label>
          <textarea
            id="detail-notes-textarea"
            rows={6}
            maxLength={MAX_NOTES_LENGTH}
            value={draft.notes}
            onChange={(e) =>
              setDraft((prev) =>
                prev
                  ? { ...prev, notes: e.target.value.slice(0, MAX_NOTES_LENGTH) }
                  : prev
              )
            }
            placeholder="Interview prep, questions to ask, or anything the employer said…"
            className="w-full p-3.5 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base leading-relaxed text-ink placeholder:text-muted/70 resize-y transition-colors"
          />
        </section>

        {/* 8. SAVED JOB DESCRIPTION */}
        <section
          aria-labelledby="detail-description-heading"
          className="pt-1 pb-4"
        >
          <div className="pb-3 border-b border-rule">
            <h2
              id="detail-description-heading"
              className="font-serif text-xl font-medium text-ink"
            >
              Saved job description
            </h2>
            <p className="mt-1 text-xs text-muted">
              Kept even if the posting closes.
            </p>
          </div>

          <div className="pt-4">
            {application.jobDescription.trim() ? (
              <>
                <p
                  ref={descriptionRef}
                  className={`text-[15px] leading-relaxed text-ink/90 whitespace-pre-wrap break-words select-text ${
                    descriptionExpanded ? '' : 'line-clamp-4'
                  }`}
                >
                  {application.jobDescription}
                </p>

                {(descriptionClamped || descriptionExpanded) && (
                  <button
                    type="button"
                    onClick={() => setDescriptionExpanded((prev) => !prev)}
                    className="mt-2 inline-flex items-center min-h-[44px] text-sm font-medium text-terracotta hover:text-terracotta/80 underline underline-offset-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta rounded-[2px]"
                  >
                    {descriptionExpanded
                      ? 'Show less'
                      : 'Read the full description'}
                  </button>
                )}
              </>
            ) : (
              <p className="text-sm text-muted">No job description saved.</p>
            )}
          </div>
        </section>
      </div>

      {/* Save changes bar — appears only when something has changed */}
      {isDirty && (
        <div className="sticky bottom-[68px] md:bottom-0 z-20 mt-6 -mx-5 sm:-mx-8 px-5 sm:px-8 py-3 bg-paper border-t border-rule flex items-center justify-between gap-4">
          <span className="text-xs text-muted">Unsaved changes</span>
          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={saving}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleteConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-5"
        >
          <div className="w-full max-w-sm bg-paper-light border border-ink rounded-[3px] p-6">
            <h2
              id="delete-confirm-title"
              className="font-serif text-xl font-medium text-ink leading-snug"
            >
              Delete this application? This can&apos;t be undone.
            </h2>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteConfirmOpen(false)}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper hover:bg-rule/45 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

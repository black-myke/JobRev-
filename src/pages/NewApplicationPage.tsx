import { useRef, useState, type FormEvent } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useFirebase } from '../contexts/FirebaseContext';
import { createApplication, type JobType } from '../lib/firebase';

interface NewApplicationPageProps {
  onBack: () => void;
  onSaved: () => void;
  initialApplicationLink?: string;
}

interface ExtractResponse {
  companyName?: string;
  jobTitle?: string;
  location?: string;
  salary?: string;
  yearsOfExperience?: string;
  keySkills?: string[];
  jobType?: JobType;
  deadline?: string;
  code?: string;
  error?: string;
}

const MAX_JOB_DESCRIPTION_LENGTH = 20000;

const JOB_TYPE_OPTIONS: Array<{ value: JobType; label: string }> = [
  { value: 'Remote', label: 'Remote' },
  { value: 'Hybrid', label: 'Hybrid' },
  { value: 'On-site', label: 'On-site' },
  { value: '', label: 'Not stated' },
];

function getLocalTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function NewApplicationPage({
  onBack,
  onSaved,
  initialApplicationLink = '',
}: NewApplicationPageProps) {
  const { user, recordActivity } = useFirebase();

  const [jobDescription, setJobDescription] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [hasExtracted, setHasExtracted] = useState(false);

  const [applied, setApplied] = useState(true);
  const [dateApplied, setDateApplied] = useState<string>(() =>
    getLocalTodayDateString()
  );
  const [appliedVia, setAppliedVia] = useState('');

  const [companyName, setCompanyName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [location, setLocation] = useState('');
  const [salary, setSalary] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState('');
  const [keySkillsText, setKeySkillsText] = useState('');
  const [jobType, setJobType] = useState<JobType>('');
  const [deadline, setDeadline] = useState('');
  const [editingDeadline, setEditingDeadline] = useState(false);
  const [applicationLink, setApplicationLink] = useState(() =>
    initialApplicationLink.trim().slice(0, 300)
  );

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const deadlineInputRef = useRef<HTMLInputElement>(null);

  const handleOpenDeadlinePicker = () => {
    setEditingDeadline(true);
    requestAnimationFrame(() => {
      const input = deadlineInputRef.current;
      if (!input) return;
      input.focus();
      if (typeof input.showPicker === 'function') {
        try {
          input.showPicker();
        } catch {
          // Browsers may block programmatic showPicker outside strict gestures.
        }
      }
    });
  };

  const handleExtract = async () => {
    if (extracting) return;
    setExtractError(null);

    if (jobDescription.trim().length === 0) {
      setExtractError('Paste a job description above first.');
      return;
    }

    if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
      setExtractError(
        'That posting is too long. Paste the main part of it.'
      );
      return;
    }

    if (!user) {
      setExtractError(
        'Unable to extract details now, please fill the details in yourself.'
      );
      return;
    }

    setExtracting(true);
    const controller = new AbortController();
    const fetchTimeoutId = window.setTimeout(() => controller.abort(), 30000);
    try {
      const sendExtractRequest = async (forceRefresh: boolean) => {
        const idToken = await user.getIdToken(forceRefresh);
        return fetch('/api/extract', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ jobDescription }),
          signal: controller.signal,
        });
      };

      let response = await sendExtractRequest(false);
      if (response.status === 401) {
        response = await sendExtractRequest(true);
      }

      let payload: ExtractResponse = {};
      try {
        payload = (await response.json()) as ExtractResponse;
      } catch {
        payload = {};
      }

      if (!response.ok) {
        if (response.status === 429 || payload.code === 'DAILY_LIMIT_REACHED') {
          setExtractError(
            "You've used today's extractions. You can still fill the details in yourself."
          );
          return;
        }
        if (response.status === 400 && payload.code === 'TOO_LONG') {
          setExtractError(
            'That posting is too long. Paste the main part of it.'
          );
          return;
        }
        if (response.status === 422 || payload.code === 'UNREADABLE_POSTING') {
          setExtractError(
            "Couldn't read that one. You can fill the details in yourself."
          );
          return;
        }
        setExtractError(
          'Unable to extract details now, please fill the details in yourself.'
        );
        return;
      }

      const extractedCompany =
        typeof payload.companyName === 'string' ? payload.companyName : '';
      const extractedTitle =
        typeof payload.jobTitle === 'string' ? payload.jobTitle : '';
      const extractedLocation =
        typeof payload.location === 'string' ? payload.location : '';
      const extractedSalary =
        typeof payload.salary === 'string' ? payload.salary : '';
      const extractedYears =
        typeof payload.yearsOfExperience === 'string'
          ? payload.yearsOfExperience
          : '';
      const extractedSkills = Array.isArray(payload.keySkills)
        ? payload.keySkills
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
            .slice(0, 12)
            .join(', ')
        : '';
      const extractedJobType: JobType =
        payload.jobType === 'Remote' ||
        payload.jobType === 'Hybrid' ||
        payload.jobType === 'On-site'
          ? payload.jobType
          : '';
      const extractedDeadline =
        typeof payload.deadline === 'string' ? payload.deadline : '';

      const hasAnyValue = Boolean(
        extractedCompany ||
          extractedTitle ||
          extractedLocation ||
          extractedSalary ||
          extractedYears ||
          extractedSkills ||
          extractedJobType ||
          extractedDeadline
      );

      if (!hasAnyValue) {
        setExtractError(
          "Couldn't read that one. You can fill the details in yourself."
        );
        return;
      }

      // Fill empty fields only — never overwrite anything the user already typed.
      if (extractedCompany) {
        setCompanyName((prev) => (prev.trim() ? prev : extractedCompany));
      }
      if (extractedTitle) {
        setJobTitle((prev) => (prev.trim() ? prev : extractedTitle));
      }
      if (extractedLocation) {
        setLocation((prev) => (prev.trim() ? prev : extractedLocation));
      }
      if (extractedSalary) {
        setSalary((prev) => (prev.trim() ? prev : extractedSalary));
      }
      if (extractedYears) {
        setYearsOfExperience((prev) => (prev.trim() ? prev : extractedYears));
      }
      if (extractedSkills) {
        setKeySkillsText((prev) => (prev.trim() ? prev : extractedSkills));
      }
      if (extractedJobType) {
        setJobType((prev) => (prev ? prev : extractedJobType));
      }
      if (extractedDeadline) {
        setDeadline((prev) => (prev ? prev : extractedDeadline));
      }

      setHasExtracted(true);
      recordActivity();
    } catch {
      setExtractError(
        'Unable to extract details now, please fill the details in yourself.'
      );
    } finally {
      window.clearTimeout(fetchTimeoutId);
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const hasDescription = jobDescription.trim().length > 0;
    const hasCompanyOrTitle =
      companyName.trim().length > 0 || jobTitle.trim().length > 0;

    if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
      setErrorMessage('That posting is too long. Paste the main part of it.');
      return;
    }

    if (!hasDescription || !hasCompanyOrTitle) {
      setErrorMessage(
        'Add the job description and a company or job title, then save.'
      );
      return;
    }

    if (!user) {
      setErrorMessage('Please sign in again before saving your application.');
      return;
    }

    const parsedSkills = keySkillsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    setSaving(true);
    try {
      await createApplication(user.uid, {
        jobDescription,
        companyName,
        jobTitle,
        location,
        salary,
        yearsOfExperience,
        keySkills: parsedSkills,
        jobType,
        applicationLink,
        applied,
        appliedVia: applied ? appliedVia : '',
        dateApplied: applied ? dateApplied : '',
        deadline,
      });
      recordActivity();
      onSaved();
    } catch {
      setErrorMessage(
        "We couldn't save that just now. Check your connection and try again."
      );
      setSaving(false);
    }
  };

  const ledgerInputClass =
    'w-full min-w-0 min-h-[44px] px-3 py-2 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base text-ink placeholder:text-muted/70 transition-colors';

  return (
    <div>
      <div className="mb-3">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-muted hover:text-ink transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back</span>
        </button>
      </div>

      <PageHeader title="New application" />

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {/* 1. Job description + 2. Extract details */}
        <section aria-labelledby="job-description-label" className="space-y-4">
          <div>
            <label
              id="job-description-label"
              htmlFor="job-description"
              className="block text-[15px] font-medium text-ink mb-2"
            >
              Job description
            </label>
            <textarea
              id="job-description"
              rows={7}
              required
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full job posting here…"
              className="w-full p-3.5 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base leading-relaxed text-ink placeholder:text-muted/70 resize-y transition-colors"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={handleExtract}
              disabled={extracting}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
            >
              {extracting ? 'Extracting…' : 'Extract details'}
            </button>
            {extracting && (
              <p
                role="status"
                className="mt-2.5 text-sm text-muted leading-relaxed"
              >
                Reading the posting...
              </p>
            )}
            {!extracting && extractError && (
              <p
                role="alert"
                className="mt-2.5 text-sm text-terracotta leading-relaxed"
              >
                {extractError}
              </p>
            )}
          </div>
        </section>

        {/* 3. Have you applied? + 4 & 5. Conditional Date applied and Applied via */}
        <section
          aria-labelledby="applied-switch-heading"
          className="pt-7 border-t border-rule space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2
              id="applied-switch-heading"
              className="font-serif text-lg font-medium text-ink"
            >
              Have you applied?
            </h2>

            <div
              role="radiogroup"
              aria-labelledby="applied-switch-heading"
              className="inline-grid grid-cols-2 p-0.5 bg-paper-light border border-rule rounded-[3px] w-full sm:w-auto"
            >
              <button
                type="button"
                role="radio"
                aria-checked={applied}
                onClick={() => setApplied(true)}
                className={`min-h-[44px] px-5 text-sm rounded-[2px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta ${
                  applied
                    ? 'bg-terracotta text-paper-light font-medium'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Applied
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!applied}
                onClick={() => setApplied(false)}
                className={`min-h-[44px] px-5 text-sm rounded-[2px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta ${
                  !applied
                    ? 'bg-terracotta text-paper-light font-medium'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Not yet
              </button>
            </div>
          </div>

          {applied && (
            <div className="border-t border-rule divide-y divide-rule border-b">
              <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
                <label
                  htmlFor="date-applied"
                  className="text-sm text-muted leading-snug"
                >
                  Date applied
                </label>
                <input
                  id="date-applied"
                  type="date"
                  value={dateApplied}
                  onChange={(e) => setDateApplied(e.target.value)}
                  className={ledgerInputClass}
                />
              </div>

              <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
                <label
                  htmlFor="applied-via"
                  className="text-sm text-muted leading-snug"
                >
                  Applied via
                </label>
                <input
                  id="applied-via"
                  type="text"
                  maxLength={300}
                  value={appliedVia}
                  onChange={(e) => setAppliedVia(e.target.value)}
                  placeholder="LinkedIn, Indeed, Email…"
                  className={ledgerInputClass}
                />
              </div>
            </div>
          )}
        </section>

        {/* 6. What the AI found */}
        <section
          aria-labelledby="ai-found-heading"
          className="pt-7 border-t border-rule"
        >
          <h2
            id="ai-found-heading"
            className="font-serif text-xl font-medium text-ink pb-3 border-b border-rule"
          >
            What was extracted
          </h2>

          <div className="divide-y divide-rule border-b border-rule">
            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-company"
                className="text-sm text-muted leading-snug"
              >
                Company
              </label>
              <input
                id="field-company"
                type="text"
                maxLength={300}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Not stated"
                className={ledgerInputClass}
              />
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-job-title"
                className="text-sm text-muted leading-snug"
              >
                Job title
              </label>
              <input
                id="field-job-title"
                type="text"
                maxLength={300}
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Not stated"
                className={ledgerInputClass}
              />
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-location"
                className="text-sm text-muted leading-snug"
              >
                Location
              </label>
              <input
                id="field-location"
                type="text"
                maxLength={300}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Not stated"
                className={ledgerInputClass}
              />
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-salary"
                className="text-sm text-muted leading-snug"
              >
                Salary
              </label>
              <input
                id="field-salary"
                type="text"
                maxLength={300}
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                placeholder="Not stated"
                className={ledgerInputClass}
              />
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-years"
                className="text-sm text-muted leading-snug"
              >
                Years of experience
              </label>
              <input
                id="field-years"
                type="text"
                maxLength={300}
                value={yearsOfExperience}
                onChange={(e) => setYearsOfExperience(e.target.value)}
                placeholder="Not stated"
                className={ledgerInputClass}
              />
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-skills"
                className="text-sm text-muted leading-snug"
              >
                Key skills
              </label>
              <input
                id="field-skills"
                type="text"
                value={keySkillsText}
                onChange={(e) => setKeySkillsText(e.target.value)}
                placeholder="Comma-separated, e.g. SQL, React"
                className={ledgerInputClass}
              />
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-start sm:items-center">
              <span
                id="field-job-type-label"
                className="text-sm text-muted leading-snug pt-2.5 sm:pt-0"
              >
                Job type
              </span>
              <div
                role="radiogroup"
                aria-labelledby="field-job-type-label"
                className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5"
              >
                {JOB_TYPE_OPTIONS.map((opt) => {
                  const selected = jobType === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setJobType(opt.value)}
                      className={`min-h-[44px] px-2.5 sm:px-3.5 py-2 text-sm rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta ${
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
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-deadline"
                className="text-sm text-muted leading-snug"
              >
                Deadline
              </label>
              {deadline === '' && !editingDeadline ? (
                <button
                  id="field-deadline"
                  type="button"
                  onClick={handleOpenDeadlinePicker}
                  className="w-full min-h-[44px] px-3 py-2 bg-paper-light border border-rule hover:border-ink/70 rounded-[3px] text-left text-base text-muted transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta"
                >
                  Not stated
                </button>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    ref={deadlineInputRef}
                    id="field-deadline"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    onBlur={() => {
                      if (deadline === '') {
                        setEditingDeadline(false);
                      }
                    }}
                    className={ledgerInputClass}
                  />
                  {deadline !== '' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeadline('');
                        setEditingDeadline(false);
                      }}
                      className="min-h-[44px] px-2.5 text-sm text-muted hover:text-ink underline underline-offset-2 whitespace-nowrap cursor-pointer rounded-[3px]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="py-3.5 grid grid-cols-[7.75rem_1fr] sm:grid-cols-[12.5rem_1fr] gap-3 sm:gap-6 items-center">
              <label
                htmlFor="field-link"
                className="text-sm text-muted leading-snug"
              >
                Application link
              </label>
              <input
                id="field-link"
                type="url"
                maxLength={300}
                value={applicationLink}
                onChange={(e) => setApplicationLink(e.target.value)}
                placeholder="Not stated"
                className={ledgerInputClass}
              />
            </div>
          </div>

          {hasExtracted && (
            <p className="mt-2.5 text-xs italic text-muted">
              Check these against the original posting.
            </p>
          )}
        </section>

        {/* 7. Save to my applications */}
        <section className="pt-2 space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="bg-paper-light border border-terracotta/50 rounded-[3px] px-4 py-3 text-sm leading-relaxed text-terracotta"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center min-h-[46px] px-6 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            {saving ? 'Saving…' : 'Save to my applications'}
          </button>
        </section>
      </form>
    </div>
  );
}

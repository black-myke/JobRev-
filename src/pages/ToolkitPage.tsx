import { useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  MAX_SAVED_LINKS,
  createSavedLink,
  deleteSavedLink,
  isSafeHttpUrl,
  normalizeHttpUrl,
  submitFeedback,
  subscribeToSavedLinks,
  updateSavedLink,
  type SavedLinkRecord,
} from '../lib/firebase';

interface ToolkitPageProps {
  onAddAsApplication: (url: string) => void;
}

const FEEDBACK_TIMESTAMP_KEY = 'jobrev_last_feedback_at_v1';
const FEEDBACK_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const SCAM_WARNING_SIGNS: readonly string[] = [
  'They ask you to pay for training, equipment, a form or a "registration fee".',
  'They ask for your bank details, BVN, NIN or ID before you have a signed offer.',
  'The interview happens only on WhatsApp or Telegram, with no company email.',
  'The email comes from a free address (like Gmail or Yahoo) pretending to be a big company.',
  'The salary is far higher than normal for the work, with very little required.',
  'You are told to keep the job secret, or to decide in a hurry.',
  'The company has no website, or you cannot find it anywhere else online.',
];

function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

function formatSavedDate(link: SavedLinkRecord): string {
  if (!link.createdAt) return 'Saved just now';
  const date = link.createdAt.toDate();
  const formatted = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `Saved ${formatted}`;
}

function validateSavedLinkFields(
  title: string,
  url: string,
  note: string
): string | null {
  const trimmedTitle = title.trim();
  const trimmedUrl = url.trim();
  const trimmedNote = note.trim();

  if (trimmedTitle.length === 0) {
    return 'Please add a title for this link.';
  }
  if (trimmedTitle.length > 200) {
    return 'Title must be 200 characters or fewer.';
  }
  if (trimmedUrl.length === 0) {
    return 'Please paste a link starting with http:// or https://.';
  }
  if (trimmedUrl.length > 500) {
    return 'Link must be 500 characters or fewer.';
  }
  if (!isSafeHttpUrl(normalizeHttpUrl(trimmedUrl))) {
    return 'Only links starting with http:// or https:// can be saved.';
  }
  if (trimmedNote.length > 1000) {
    return 'Note must be 1,000 characters or fewer.';
  }
  return null;
}

function isWithinFeedbackCooldown(): boolean {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_TIMESTAMP_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    return Date.now() - timestamp < FEEDBACK_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function recordFeedbackSentNow(): void {
  try {
    window.localStorage.setItem(FEEDBACK_TIMESTAMP_KEY, String(Date.now()));
  } catch {
    // Ignore localStorage unavailability.
  }
}

export function ToolkitPage({ onAddAsApplication }: ToolkitPageProps) {
  const { user, recordActivity } = useFirebase();

  // Section A: Look later (saved links)
  const [savedLinks, setSavedLinks] = useState<SavedLinkRecord[]>([]);
  const [linksLoading, setLinksLoading] = useState(true);
  const [linksLoadError, setLinksLoadError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newNote, setNewNote] = useState('');
  const [savingNew, setSavingNew] = useState(false);
  const [newFormError, setNewFormError] = useState<string | null>(null);
  const [linkActionError, setLinkActionError] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Section C: Rate JobRev (feedback)
  const [rating, setRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [alreadySentToday, setAlreadySentToday] = useState<boolean>(() =>
    isWithinFeedbackCooldown()
  );

  useEffect(() => {
    if (!user) return;
    setLinksLoading(true);
    setLinksLoadError(null);
    const unsubscribe = subscribeToSavedLinks(
      user.uid,
      (items) => {
        setSavedLinks(items);
        setLinksLoading(false);
        setLinksLoadError(null);
      },
      () => {
        setLinksLoading(false);
        setLinksLoadError(
          "We couldn't load your saved links right now. Please try again shortly."
        );
      }
    );
    return unsubscribe;
  }, [user]);

  const atLimit = savedLinks.length >= MAX_SAVED_LINKS;

  const handleSaveNewLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || savingNew) return;
    setNewFormError(null);
    setLinkActionError(null);

    if (atLimit) {
      setNewFormError(
        'You have reached 200 saved links. Delete some to add more.'
      );
      return;
    }

    const validationError = validateSavedLinkFields(newTitle, newUrl, newNote);
    if (validationError) {
      setNewFormError(validationError);
      return;
    }

    setSavingNew(true);
    try {
      await createSavedLink(user.uid, {
        title: newTitle,
        url: newUrl,
        note: newNote,
      });
      setNewTitle('');
      setNewUrl('');
      setNewNote('');
      recordActivity();
    } catch {
      setNewFormError(
        "We couldn't save that link right now. Please check your connection and try again."
      );
    } finally {
      setSavingNew(false);
    }
  };

  const handleStartEdit = (link: SavedLinkRecord) => {
    setConfirmDeleteId(null);
    setLinkActionError(null);
    setEditError(null);
    setEditingId(link.id);
    setEditTitle(link.title);
    setEditUrl(link.url);
    setEditNote(link.note);
  };

  const handleCancelEdit = () => {
    if (savingEdit) return;
    setEditingId(null);
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent, link: SavedLinkRecord) => {
    e.preventDefault();
    if (!user || savingEdit) return;
    setEditError(null);

    const validationError = validateSavedLinkFields(editTitle, editUrl, editNote);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    setSavingEdit(true);
    try {
      await updateSavedLink(user.uid, link, {
        title: editTitle,
        url: editUrl,
        note: editNote,
      });
      setEditingId(null);
      recordActivity();
    } catch {
      setEditError(
        "We couldn't save your changes right now. Please try again."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (linkId: string) => {
    if (!user || deletingId) return;
    setLinkActionError(null);
    setDeletingId(linkId);
    try {
      await deleteSavedLink(user.uid, linkId);
      setConfirmDeleteId(null);
      if (editingId === linkId) {
        setEditingId(null);
      }
      recordActivity();
    } catch {
      setLinkActionError(
        "We couldn't delete that link right now. Please try again."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleSendFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (sendingFeedback) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);

    if (isWithinFeedbackCooldown()) {
      setAlreadySentToday(true);
      setFeedbackError('You already sent feedback today. Thank you.');
      return;
    }

    if (rating < 1 || rating > 5) {
      setFeedbackError('Please choose a star rating from 1 to 5.');
      return;
    }

    if (feedbackMessage.trim().length > 2000) {
      setFeedbackError('Message must be 2,000 characters or fewer.');
      return;
    }

    setSendingFeedback(true);
    try {
      await submitFeedback(rating, feedbackMessage);
      recordFeedbackSentNow();
      setRating(0);
      setHoveredRating(0);
      setFeedbackMessage('');
      setAlreadySentToday(false);
      setFeedbackSuccess('Thank you. We read every message.');
      recordActivity();
    } catch {
      setFeedbackError(
        "We couldn't send your feedback just now. Please try again."
      );
    } finally {
      setSendingFeedback(false);
    }
  };

  const inputClass =
    'w-full min-w-0 min-h-[44px] px-3 py-2 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base text-ink placeholder:text-muted/70 transition-colors';

  const displayedStars = hoveredRating || rating;

  return (
    <div>
      <PageHeader title="Toolkit" />

      <div className="space-y-10">
        {/* Section A: Look later (saved links) */}
        <section aria-labelledby="toolkit-look-later-heading">
          <h2
            id="toolkit-look-later-heading"
            className="font-serif text-xl sm:text-2xl font-medium text-ink"
          >
            Look later
          </h2>
          <p className="mt-1.5 text-[15px] text-muted leading-relaxed">
            Save job sites and postings to check later.
          </p>

          {atLimit && (
            <p
              role="status"
              className="mt-4 px-3.5 py-2.5 bg-paper-light border border-terracotta/50 rounded-[3px] text-sm text-terracotta"
            >
              You have reached 200 saved links. Delete some to add more.
            </p>
          )}

          <form
            onSubmit={handleSaveNewLink}
            noValidate
            className="mt-5 space-y-4 border-t border-b border-rule py-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="saved-link-title"
                  className="block text-sm font-medium text-ink mb-1.5"
                >
                  Title
                </label>
                <input
                  id="saved-link-title"
                  type="text"
                  required
                  maxLength={200}
                  disabled={savingNew || atLimit}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Product Designer at Paystack"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="saved-link-url"
                  className="block text-sm font-medium text-ink mb-1.5"
                >
                  Link
                </label>
                <input
                  id="saved-link-url"
                  type="url"
                  required
                  maxLength={500}
                  disabled={savingNew || atLimit}
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://…"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="saved-link-note"
                className="block text-sm font-medium text-ink mb-1.5"
              >
                Note <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea
                id="saved-link-note"
                rows={2}
                maxLength={1000}
                disabled={savingNew || atLimit}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Anything to remember when you come back to it…"
                className="w-full min-w-0 px-3 py-2.5 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base leading-relaxed text-ink placeholder:text-muted/70 resize-y transition-colors"
              />
            </div>

            {newFormError && (
              <p role="alert" className="text-sm text-terracotta leading-relaxed">
                {newFormError}
              </p>
            )}

            <div>
              <button
                type="submit"
                disabled={savingNew || atLimit}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                {savingNew ? 'Saving…' : 'Save link'}
              </button>
            </div>
          </form>

          {linkActionError && (
            <p role="alert" className="mt-4 text-sm text-terracotta">
              {linkActionError}
            </p>
          )}

          <div className="mt-6">
            {linksLoading ? (
              <p className="text-sm text-muted py-4">Loading saved links…</p>
            ) : linksLoadError ? (
              <p role="alert" className="text-sm text-terracotta py-4">
                {linksLoadError}
              </p>
            ) : savedLinks.length === 0 ? (
              <p className="text-[15px] text-muted py-4 leading-relaxed">
                Nothing saved yet. Paste a link above to check it later.
              </p>
            ) : (
              <ul className="divide-y divide-rule border-t border-b border-rule">
                {savedLinks.map((link) => {
                  const isEditing = editingId === link.id;
                  const isConfirmingDelete = confirmDeleteId === link.id;
                  const isDeleting = deletingId === link.id;
                  const safeUrl = isSafeHttpUrl(link.url);

                  return (
                    <li key={link.id} className="py-4">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => handleSaveEdit(e, link)}
                          noValidate
                          className="space-y-3.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label
                                htmlFor={`edit-title-${link.id}`}
                                className="block text-xs uppercase tracking-[0.07em] text-muted mb-1"
                              >
                                Title
                              </label>
                              <input
                                id={`edit-title-${link.id}`}
                                type="text"
                                required
                                maxLength={200}
                                disabled={savingEdit}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`edit-url-${link.id}`}
                                className="block text-xs uppercase tracking-[0.07em] text-muted mb-1"
                              >
                                Link
                              </label>
                              <input
                                id={`edit-url-${link.id}`}
                                type="url"
                                required
                                maxLength={500}
                                disabled={savingEdit}
                                value={editUrl}
                                onChange={(e) => setEditUrl(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-note-${link.id}`}
                              className="block text-xs uppercase tracking-[0.07em] text-muted mb-1"
                            >
                              Note
                            </label>
                            <textarea
                              id={`edit-note-${link.id}`}
                              rows={2}
                              maxLength={1000}
                              disabled={savingEdit}
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              className="w-full min-w-0 px-3 py-2 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base leading-relaxed text-ink resize-y transition-colors"
                            />
                          </div>

                          {editError && (
                            <p role="alert" className="text-sm text-terracotta">
                              {editError}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <button
                              type="submit"
                              disabled={savingEdit}
                              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                            >
                              {savingEdit ? 'Saving…' : 'Save changes'}
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={handleCancelEdit}
                              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-paper-light hover:bg-rule/40 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div>
                          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-4">
                            <h3 className="font-sans text-[15px] font-semibold text-ink break-words">
                              {link.title}
                            </h3>
                            <span className="text-xs text-muted whitespace-nowrap shrink-0">
                              {formatSavedDate(link)}
                            </span>
                          </div>

                          <p className="mt-0.5 text-sm text-muted break-all">
                            {extractDomain(link.url)}
                          </p>

                          {link.note && (
                            <p className="mt-2 text-sm text-ink/90 leading-relaxed whitespace-pre-wrap break-words">
                              {link.note}
                            </p>
                          )}

                          {isConfirmingDelete ? (
                            <div className="mt-3 pt-3 border-t border-rule flex flex-wrap items-center gap-3">
                              <span className="text-sm text-ink">
                                Delete this saved link?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => handleConfirmDelete(link.id)}
                                  className="inline-flex items-center justify-center min-h-[44px] px-4 py-1.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                                >
                                  {isDeleting ? 'Deleting…' : 'Delete'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="inline-flex items-center justify-center min-h-[44px] px-4 py-1.5 bg-paper-light hover:bg-rule/40 border border-rule text-ink text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2 -ml-2 flex flex-wrap items-center gap-x-1 gap-y-0.5">
                              {safeUrl ? (
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center min-h-[44px] px-2 text-sm font-medium text-terracotta hover:text-terracotta/80 underline underline-offset-4 transition-colors rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                                >
                                  Open
                                </a>
                              ) : (
                                <span className="inline-flex items-center min-h-[44px] px-2 text-sm text-muted">
                                  Invalid link
                                </span>
                              )}

                              <span
                                aria-hidden="true"
                                className="text-rule select-none"
                              >
                                &middot;
                              </span>

                              <button
                                type="button"
                                onClick={() => onAddAsApplication(link.url)}
                                className="inline-flex items-center min-h-[44px] px-2 text-sm font-medium text-ink hover:text-terracotta transition-colors cursor-pointer rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                              >
                                Add as application
                              </button>

                              <span
                                aria-hidden="true"
                                className="text-rule select-none"
                              >
                                &middot;
                              </span>

                              <button
                                type="button"
                                onClick={() => handleStartEdit(link)}
                                className="inline-flex items-center min-h-[44px] px-2 text-sm text-muted hover:text-ink transition-colors cursor-pointer rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                              >
                                Edit
                              </button>

                              <span
                                aria-hidden="true"
                                className="text-rule select-none"
                              >
                                &middot;
                              </span>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setConfirmDeleteId(link.id);
                                }}
                                className="inline-flex items-center min-h-[44px] px-2 text-sm text-muted hover:text-terracotta transition-colors cursor-pointer rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Section B: Scam check (static tips, nothing saved) */}
        <section
          aria-labelledby="toolkit-scam-check-heading"
          className="pt-9 border-t border-rule"
        >
          <h2
            id="toolkit-scam-check-heading"
            className="font-serif text-xl sm:text-2xl font-medium text-ink"
          >
            Spot a job scam
          </h2>

          <p className="mt-2.5 text-[15px] text-ink leading-relaxed max-w-[70ch]">
            Real employers do not ask you to pay to get a job. Watch for these
            signs:
          </p>

          <ul className="mt-4 space-y-2.5 list-disc pl-5 text-[15px] text-ink/90 leading-relaxed max-w-[70ch]">
            {SCAM_WARNING_SIGNS.map((sign) => (
              <li key={sign}>{sign}</li>
            ))}
          </ul>

          <p className="mt-5 text-[15px] font-medium text-ink leading-relaxed max-w-[70ch]">
            If something feels wrong, stop and check with the company directly
            using details you found yourself.
          </p>
        </section>

        {/* Section C: Rate JobRev (in-app feedback) */}
        <section
          aria-labelledby="toolkit-feedback-heading"
          className="pt-9 border-t border-rule"
        >
          <h2
            id="toolkit-feedback-heading"
            className="font-serif text-xl sm:text-2xl font-medium text-ink"
          >
            Rate JobRev
          </h2>
          <p className="mt-1.5 text-[15px] text-muted leading-relaxed">
            Tell us how JobRev is working for you.
          </p>

          {alreadySentToday && !feedbackSuccess && !feedbackError && (
            <p
              role="status"
              className="mt-4 px-3.5 py-2.5 bg-paper-light border border-rule rounded-[3px] text-sm text-muted"
            >
              You already sent feedback today. Thank you.
            </p>
          )}

          <form
            onSubmit={handleSendFeedback}
            noValidate
            className="mt-5 space-y-4 max-w-xl"
          >
            <div>
              <span
                id="feedback-rating-label"
                className="block text-sm font-medium text-ink mb-2"
              >
                Rating
              </span>
              <div
                role="radiogroup"
                aria-labelledby="feedback-rating-label"
                className="inline-flex items-center gap-1"
                onMouseLeave={() => setHoveredRating(0)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = star <= displayedStars;
                  const isChecked = rating === star;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={isChecked}
                      aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                      disabled={sendingFeedback}
                      onMouseEnter={() => setHoveredRating(star)}
                      onClick={() => {
                        setRating(star);
                        setFeedbackError(null);
                        setFeedbackSuccess(null);
                      }}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[3px] cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                    >
                      <svg
                        width="26"
                        height="26"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className={
                          isFilled
                            ? 'text-terracotta fill-terracotta'
                            : 'text-muted fill-none'
                        }
                      >
                        <path
                          d="M12 2.75l2.84 5.75 6.35.92-4.6 4.48 1.09 6.32L12 17.24l-5.68 2.98 1.09-6.32-4.6-4.48 6.35-.92L12 2.75z"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="feedback-message"
                className="block text-sm font-medium text-ink mb-1.5"
              >
                What would make JobRev better?{' '}
                <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea
                id="feedback-message"
                rows={4}
                maxLength={2000}
                disabled={sendingFeedback}
                value={feedbackMessage}
                onChange={(e) => setFeedbackMessage(e.target.value)}
                placeholder="Share a quick thought or suggestion…"
                className="w-full min-w-0 px-3 py-2.5 bg-paper-light border border-rule focus:border-ink focus:outline-none rounded-[3px] text-base leading-relaxed text-ink placeholder:text-muted/70 resize-y transition-colors"
              />
            </div>

            {feedbackSuccess && (
              <p
                role="status"
                className="text-sm font-medium text-ink leading-relaxed"
              >
                {feedbackSuccess}
              </p>
            )}

            {feedbackError && (
              <p
                role="alert"
                className="text-sm text-terracotta leading-relaxed"
              >
                {feedbackError}
              </p>
            )}

            <div>
              <button
                type="submit"
                disabled={sendingFeedback}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
              >
                {sendingFeedback ? 'Sending…' : 'Send feedback'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

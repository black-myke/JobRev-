import {
  formatLocalDateToYmd,
  getLocalTodayDateString,
} from './dateUtils';
import type { ApplicationRecord } from './firebase';

const CSV_HEADERS = [
  'Company',
  'Job title',
  'Status',
  'Applied',
  'Applied via',
  'Date applied',
  'Deadline',
  'Location',
  'Salary',
  'Years of experience',
  'Job type',
  'Key skills',
  'Contact person',
  'Application link',
  'Notes',
  'Status history',
  'Job description',
  'Date created',
] as const;

const FORMULA_START_RE = /^[=+\-@]/;

function escapeCsvCell(raw: string): string {
  const safe = FORMULA_START_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatStatusHistory(app: ApplicationRecord): string {
  return app.statusHistory
    .map((entry) => {
      const dateStr = formatLocalDateToYmd(entry.date.toDate());
      return `${entry.status} (${dateStr})`;
    })
    .join('; ');
}

function formatCreatedDate(app: ApplicationRecord): string {
  if (app.createdAt) {
    return formatLocalDateToYmd(app.createdAt.toDate());
  }
  const firstHist = app.statusHistory[0]?.date;
  if (firstHist) {
    return formatLocalDateToYmd(firstHist.toDate());
  }
  return '';
}

export function buildApplicationsCsv(
  applications: ApplicationRecord[]
): string {
  const sorted = [...applications].sort((a, b) => {
    const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
    if (bMs !== aMs) return bMs - aMs;
    return b.dateApplied.localeCompare(a.dateApplied);
  });

  const rows: string[] = [CSV_HEADERS.map(escapeCsvCell).join(',')];

  for (const app of sorted) {
    const cells: string[] = [
      app.companyName,
      app.jobTitle,
      app.status,
      app.applied ? 'Yes' : 'No',
      app.applied ? app.appliedVia : '',
      app.applied ? app.dateApplied : '',
      app.deadline,
      app.location,
      app.salary,
      app.yearsOfExperience,
      app.jobType,
      app.keySkills.join('; '),
      app.contactPerson,
      app.applicationLink,
      app.notes,
      formatStatusHistory(app),
      app.jobDescription,
      formatCreatedDate(app),
    ];
    rows.push(cells.map(escapeCsvCell).join(','));
  }

  return rows.join('\r\n');
}

export function downloadApplicationsCsv(
  applications: ApplicationRecord[]
): void {
  const csvContent = buildApplicationsCsv(applications);
  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const filename = `jobrev-export-${getLocalTodayDateString()}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

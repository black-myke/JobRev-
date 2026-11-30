const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatLocalDateToYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTodayDateString(): string {
  return formatLocalDateToYmd(new Date());
}

export function getRelativeLocalDateString(offsetDays: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return formatLocalDateToYmd(date);
}

export function formatShortDate(dateStr: string): string {
  const match = DATE_RE.exec(dateStr.trim());
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return '';
  }
  const currentYear = new Date().getFullYear();
  const base = `${day} ${SHORT_MONTHS[monthIndex]}`;
  return year === currentYear ? base : `${base} ${year}`;
}

export function isWithinNextSevenDays(
  dateStr: string,
  todayStr: string = getLocalTodayDateString()
): boolean {
  if (!DATE_RE.test(dateStr)) return false;
  const maxDateStr = getRelativeLocalDateString(7);
  return dateStr >= todayStr && dateStr <= maxDateStr;
}

export function diffCalendarDays(
  fromYmd: string,
  toYmd: string
): number | null {
  const fromMatch = DATE_RE.exec(fromYmd.trim());
  const toMatch = DATE_RE.exec(toYmd.trim());
  if (!fromMatch || !toMatch) return null;

  const fromUtc = Date.UTC(
    Number(fromMatch[1]),
    Number(fromMatch[2]) - 1,
    Number(fromMatch[3])
  );
  const toUtc = Date.UTC(
    Number(toMatch[1]),
    Number(toMatch[2]) - 1,
    Number(toMatch[3])
  );
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

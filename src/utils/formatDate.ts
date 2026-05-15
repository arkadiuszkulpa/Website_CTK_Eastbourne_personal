/**
 * Single source for the "30 April 2026" date label used across post cards,
 * the post detail page, and the newsletter listing. Pulling it out of four
 * inline `toLocaleDateString(...)` calls means a future change to the
 * format (e.g. add weekday, switch to a relative label) is one edit.
 */

const DEFAULT_OPTIONS: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
};

const DEFAULT_LOCALE = 'en-GB';

export function formatDate(
  date: Date,
  options: Intl.DateTimeFormatOptions = DEFAULT_OPTIONS,
  locale: string = DEFAULT_LOCALE,
): string {
  return date.toLocaleDateString(locale, options);
}

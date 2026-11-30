/**
 * True when a failed cachedJson call was the API saying the record does not
 * exist. A page load turns that into a real 404 — an address for a record that
 * is not there answered 200, so search engines saw a page ("soft 404"). Any
 * other failure (API down, timeout) keeps the page's own fallback.
 */
export const isNotFound = (cause: unknown): boolean =>
  typeof cause === 'object' && cause !== null && (cause as { status?: unknown }).status === 404;

/**
 * The status for a detail page whose record could not be loaded: 404 only when
 * the API answered and had no such record; 503 when it was busy, throttled or
 * unreachable (0), so search engines retry instead of dropping the page.
 */
/** The HTTP status a failed API call answered with; 0 when it got no answer at all. */
export const failureStatus = (cause: unknown): number => {
  const status = (cause as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : 0;
};

export const missingRecordStatus = (apiStatus: number): 404 | 503 =>
  apiStatus === 404 || (apiStatus >= 200 && apiStatus < 300) ? 404 : 503;

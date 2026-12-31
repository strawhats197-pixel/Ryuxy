/**
 * Maps raw Raphael / Gemini / provider errors to accurate, concise user messages
 * instead of lumping non-timeout failures into a generic timeout banner.
 */
export function classifyRaphaelErrorMessage(err: unknown): string {
  const errName =
    err && typeof err === 'object' && 'name' in err
      ? String((err as {name?: unknown}).name || '')
      : '';
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const lower = rawMsg.toLowerCase();

  // 1. Missing / invalid / unauthorized API key
  if (
    lower.includes('no ai api key') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('unauthorized') ||
    /\b(401|403)\b/.test(lower) ||
    lower.includes('permission denied')
  ) {
    return 'Invalid or missing AI API key. Check Profile → AI & Key.';
  }

  // 2. Rate limit / quota exhaustion
  if (
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests') ||
    /\b429\b/.test(lower)
  ) {
    return 'AI rate limit reached. Wait a moment and tap Retry.';
  }

  // 3. Model unavailable / bad request
  if (
    (lower.includes('model') && (lower.includes('not found') || lower.includes('not supported') || lower.includes('invalid'))) ||
    /\b404\b/.test(lower) ||
    lower.includes('invalid argument')
  ) {
    return 'Selected AI model is unavailable. Try switching models in Profile → AI & Key.';
  }

  // 4. Offline / network failures
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('offline')
  ) {
    return 'Network error — check your connection and tap Retry.';
  }

  // 5. Genuine timeout errors only (never generic aborts or HTTP errors)
  if (
    errName === 'TimeoutError' ||
    /\btimed?\s*out\b|\btimeout\b|\bsignal timed out\b/.test(lower)
  ) {
    return 'Raphael took too long to respond. Tap Retry to try again.';
  }

  const cleaned = rawMsg.replace(/[\r\n\t]+/g, ' ').trim();
  return cleaned
    ? cleaned.slice(0, 180)
    : 'Raphael could not process that request right now.';
}

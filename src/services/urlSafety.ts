export function isSafeExternalUrl(raw: unknown, allowTelegram = false): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'http:' || proto === 'https:') return true;
    if (allowTelegram && proto === 'tg:') return true;
    return false;
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(raw: unknown, allowTelegram = false): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!isSafeExternalUrl(trimmed, allowTelegram)) return undefined;
  return trimmed;
}

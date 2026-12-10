import net from 'net';

export type ServerAiProvider = 'gemini' | 'openrouter' | 'custom';

export interface ResolvedAiConfig {
  apiKey: string;
  provider: ServerAiProvider;
  model: string;
  baseUrl?: string;
}

function expandIpv6ToWords(rawIp: string): number[] | null {
  let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx >= 0) ip = ip.slice(0, zoneIdx);
  if (!ip.includes(':')) return null;

  // Handle embedded IPv4 tail (e.g. ::ffff:127.0.0.1 or 0:0:0:0:0:ffff:169.254.169.254)
  const lastColon = ip.lastIndexOf(':');
  const tail = ip.slice(lastColon + 1);
  if (tail.includes('.')) {
    if (!net.isIPv4(tail)) return null;
    const octets = tail.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = ip.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const segs = side.split(':');
    const out: number[] = [];
    for (const seg of segs) {
      if (!/^[0-9a-f]{1,4}$/.test(seg)) return null;
      out.push(parseInt(seg, 16));
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const words = parseSide(doubleColonParts[0]);
    return words && words.length === 8 ? words : null;
  }

  const left = parseSide(doubleColonParts[0]);
  const right = parseSide(doubleColonParts[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function isPrivateIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if (
    ![a, b, c, d].every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
  ) {
    return true;
  }
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol assignments
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

export function isPrivateIpAddress(ip: string): boolean {
  let cleaned = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = cleaned.indexOf('%');
  if (zoneIdx >= 0) cleaned = cleaned.slice(0, zoneIdx);
  if (!cleaned) return true;

  if (net.isIPv4(cleaned)) {
    const [a, b, c, d] = cleaned.split('.').map(Number);
    return isPrivateIpv4Octets(a, b, c, d);
  }

  const words = expandIpv6ToWords(cleaned);
  if (words) {
    // :: (unspecified)
    if (words.every((w) => w === 0)) return true;
    // ::1 (loopback)
    if (words.slice(0, 7).every((w) => w === 0) && words[7] === 1) return true;
    // ::ffff:0:0/96 (IPv4-mapped IPv6)
    if (words.slice(0, 5).every((w) => w === 0) && words[5] === 0xffff) {
      return isPrivateIpv4Octets(
        (words[6] >> 8) & 0xff,
        words[6] & 0xff,
        (words[7] >> 8) & 0xff,
        words[7] & 0xff
      );
    }
    // ::/96 IPv4-compatible deprecated
    if (words.slice(0, 6).every((w) => w === 0)) {
      return isPrivateIpv4Octets(
        (words[6] >> 8) & 0xff,
        words[6] & 0xff,
        (words[7] >> 8) & 0xff,
        words[7] & 0xff
      );
    }
    // 64:ff9b::/96 & 64:ff9b:1::/48 NAT64
    if (words[0] === 0x0064 && words[1] === 0xff9b) {
      return isPrivateIpv4Octets(
        (words[6] >> 8) & 0xff,
        words[6] & 0xff,
        (words[7] >> 8) & 0xff,
        words[7] & 0xff
      );
    }
    // 100::/64 Discard prefix
    if (words[0] === 0x0100 && words.slice(1, 4).every((w) => w === 0)) return true;
    // fc00::/7 Unique local IPv6
    if ((words[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-local IPv6
    if ((words[0] & 0xffc0) === 0xfe80) return true;
    // fec0::/10 Deprecated site-local
    if ((words[0] & 0xffc0) === 0xfec0) return true;
    // ff00::/8 Multicast
    if ((words[0] & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 Documentation
    if (words[0] === 0x2001 && words[1] === 0x0db8) return true;
    return false;
  }

  // Fallback textual guards
  if (
    cleaned === '::1' ||
    cleaned === '::' ||
    cleaned.startsWith('fe80:') ||
    cleaned.startsWith('fc') ||
    cleaned.startsWith('fd') ||
    cleaned.startsWith('::ffff:')
  ) {
    return true;
  }

  return true;
}

export function stripHostnameBrackets(hostname: string): string {
  return hostname.trim().replace(/^\[|\]$/g, '').toLowerCase();
}

export function isPublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;

    const host = stripHostnameBrackets(parsed.hostname).replace(/\.+$/, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }

    if (net.isIP(host) || host.includes(':')) {
      if (isPrivateIpAddress(host)) return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function detectServerAiProvider(key: string): ServerAiProvider {
  const k = key.trim();
  if (k.startsWith('sk-or-')) return 'openrouter';
  if (k.startsWith('AIza')) return 'gemini';
  if (k.startsWith('sk-')) return 'custom';
  return 'gemini';
}

export function resolveAiConfigFromValues(input: {
  headerKey?: string;
  bodyKey?: string;
  envGeminiKey?: string;
  rawProvider?: string;
  rawModel?: string;
  rawBaseUrl?: string;
  defaultGeminiModel: string;
}): ResolvedAiConfig | null {
  const userApiKey = (input.headerKey || input.bodyKey || '').trim();
  const rawProvider = (input.rawProvider || 'auto').trim().toLowerCase();
  const rawBaseUrl = (input.rawBaseUrl || '').trim();

  let provider: ServerAiProvider;
  if (rawProvider === 'gemini' || rawProvider === 'openrouter' || rawProvider === 'custom') {
    provider = rawProvider;
  } else if (rawBaseUrl) {
    provider = 'custom';
  } else {
    provider = userApiKey ? detectServerAiProvider(userApiKey) : 'gemini';
  }

  const hasCustomBaseUrl = Boolean(rawBaseUrl);
  if (provider !== 'gemini' || hasCustomBaseUrl) {
    if (!userApiKey) {
      throw new Error(
        'An explicit user API key is required when using OpenRouter, custom providers, or a custom Base URL.'
      );
    }
  }

  const apiKey =
    provider === 'gemini' && !hasCustomBaseUrl
      ? userApiKey || (input.envGeminiKey || '').trim()
      : userApiKey;
  if (!apiKey) return null;

  const rawModel = (input.rawModel || '').trim();
  const model =
    rawModel ||
    (provider === 'openrouter'
      ? 'openrouter/free'
      : provider === 'custom'
      ? 'gpt-4o-mini'
      : input.defaultGeminiModel);

  let baseUrl: string | undefined;
  if (provider === 'openrouter') {
    baseUrl = 'https://openrouter.ai/api/v1';
  } else if (provider === 'custom') {
    const clean = rawBaseUrl || 'https://api.openai.com/v1';
    const parsed = isPublicHttpUrl(clean);
    if (!parsed) {
      throw new Error('Custom AI Base URL must be a valid public http(s) URL.');
    }
    baseUrl = parsed.toString().replace(/\/+$/, '');
  }

  return {apiKey, provider, model, baseUrl};
}

export function isGraphqlMutation(query: string): boolean {
  if (typeof query !== 'string' || !query.trim()) return false;
  let stripped = '';
  let i = 0;
  const len = query.length;
  while (i < len) {
    const ch = query[i];
    // Line comment
    if (ch === '#') {
      while (i < len && query[i] !== '\n' && query[i] !== '\r') i += 1;
      stripped += ' ';
      continue;
    }
    // Block string """..."""
    if (query.startsWith('"""', i)) {
      i += 3;
      let closed = false;
      while (i < len) {
        if (query[i] === '\\' && query.startsWith('"""', i + 1)) {
          i += 4;
          continue;
        }
        if (query.startsWith('"""', i)) {
          i += 3;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) return true; // fail closed on malformed string
      stripped += ' ';
      continue;
    }
    // Regular string "..."
    if (ch === '"') {
      i += 1;
      let closed = false;
      while (i < len) {
        if (query[i] === '\\') {
          i += 2;
          continue;
        }
        if (query[i] === '"') {
          i += 1;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) return true; // fail closed on malformed string
      stripped += ' ';
      continue;
    }
    stripped += ch;
    i += 1;
  }

  let depth = 0;
  let token = '';
  const flushToken = (): boolean => {
    if (!token) return false;
    const isMut = depth === 0 && (token === 'mutation' || token === 'subscription');
    token = '';
    return isMut;
  };

  for (let idx = 0; idx < stripped.length; idx += 1) {
    const ch = stripped[idx];
    if (/[a-zA-Z0-9_]/.test(ch)) {
      token += ch;
      continue;
    }
    if (flushToken()) return true;
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth < 0) return true; // fail closed on malformed query
    }
  }
  return flushToken();
}

const TRUSTED_GITHUB_EXTENSION_HOSTS = new Set([
  'raw.githubusercontent.com',
  'github.com',
  'api.github.com',
]);

const TRUSTED_GITHUB_APK_CDN_HOSTS = new Set([
  'raw.githubusercontent.com',
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'codeload.github.com',
]);

export function sanitizeReleaseTagForFilename(rawTag?: string | null): string {
  const cleaned = String(rawTag || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 48);
  return cleaned || 'latest';
}

export function validateTrustedGithubExtensionUrl(
  rawUrl: string,
  kind: 'repo' | 'apk',
  allowCdnRedirects = false
): URL | null {
  const parsed = isPublicHttpUrl(rawUrl);
  if (!parsed || parsed.protocol !== 'https:') return null;
  const host = stripHostnameBrackets(parsed.hostname);
  const allowedHosts =
    kind === 'apk' && allowCdnRedirects
      ? TRUSTED_GITHUB_APK_CDN_HOSTS
      : TRUSTED_GITHUB_EXTENSION_HOSTS;
  const isGithubUserContentCdn =
    kind === 'apk' &&
    allowCdnRedirects &&
    (host === 'githubusercontent.com' || host.endsWith('.githubusercontent.com'));
  if (!allowedHosts.has(host) && !isGithubUserContentCdn) return null;

  const decodedPath = (() => {
    try {
      return decodeURIComponent(parsed.pathname);
    } catch {
      return parsed.pathname;
    }
  })();
  if (decodedPath.includes('..')) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (!allowCdnRedirects && segments.length < 2) return null;

  if (kind === 'apk' && !allowCdnRedirects) {
    if (!/\.apk$/i.test(parsed.pathname) && !parsed.pathname.includes('/releases/')) {
      return null;
    }
  }
  return parsed;
}

export function validateSuwayomiImagePath(
  suwayomiBaseUrl: string,
  rawPath: string
): URL | null {
  const trimmed = (rawPath || '').trim();
  if (!trimmed || !trimmed.startsWith('/api/')) return null;
  if (
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('://') ||
    trimmed.includes('@')
  ) {
    return null;
  }

  let expectedBase: URL;
  try {
    expectedBase = new URL(suwayomiBaseUrl);
  } catch {
    return null;
  }

  let resolved: URL;
  try {
    resolved = new URL(trimmed, expectedBase);
  } catch {
    return null;
  }

  if (resolved.origin !== expectedBase.origin) return null;
  if (!resolved.pathname.startsWith('/api/')) return null;
  if (resolved.pathname.includes('..')) return null;

  return isPublicHttpUrl(resolved.toString());
}

export function isTrustedAudioHost(hostname: string, extraHosts: string[] = []): boolean {
  const host = stripHostnameBrackets(hostname).replace(/\.+$/, '');
  if (!host) return false;
  if (
    host === 'audio-ssl.itunes.apple.com' ||
    host === 'mzstatic.com' ||
    host.endsWith('.mzstatic.com') ||
    host.endsWith('.itunes.apple.com') ||
    host === 'discoveryprovider.audius.co' ||
    host.endsWith('.audius.co') ||
    host.endsWith('.audius.org') ||
    host.endsWith('.googlevideo.com')
  ) {
    return true;
  }
  return extraHosts.some((h) => host === h.toLowerCase());
}

const EXPLICIT_CORS_ORIGINS = new Set([
  'https://ryuxy.onrender.com',
  'https://ais-dev-5p7cwe4neyai6tf3lxjy47-853107898240.asia-southeast1.run.app',
  'https://ais-pre-5p7cwe4neyai6tf3lxjy47-853107898240.asia-southeast1.run.app',
  'https://localhost',
  'http://localhost:3000',
  'http://localhost:5173',
  'capacitor://localhost',
]);

function normalizeExactOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed === 'capacitor://localhost') return 'capacitor://localhost';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.origin || u.origin === 'null') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function isAllowedCorsOrigin(
  origin: string | undefined,
  env: {APP_URL?: string; ALLOWED_ORIGINS?: string} = process.env
): string | null {
  if (!origin) return null;
  const trimmed = origin.trim();
  const normalizedOrigin = normalizeExactOrigin(trimmed);
  if (!normalizedOrigin || trimmed !== normalizedOrigin) return null;

  const appOrigin = env.APP_URL ? normalizeExactOrigin(env.APP_URL) : null;
  if (appOrigin && appOrigin === normalizedOrigin) {
    return trimmed;
  }

  const extra = (env.ALLOWED_ORIGINS || '').trim();
  if (extra) {
    for (const entry of extra.split(',')) {
      const extraOrigin = normalizeExactOrigin(entry);
      if (extraOrigin && extraOrigin === normalizedOrigin) {
        return trimmed;
      }
    }
  }

  if (EXPLICIT_CORS_ORIGINS.has(normalizedOrigin)) {
    return trimmed;
  }
  return null;
}


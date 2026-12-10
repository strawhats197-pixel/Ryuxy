import net from 'net';

export type ServerAiProvider = 'gemini' | 'openrouter' | 'custom';

export interface ResolvedAiConfig {
  provider: ServerAiProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export function stripHostnameBrackets(hostname: string): string {
  return hostname.trim().replace(/^\[|\]$/g, '');
}

function isIpv4PrivateOrReserved(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = nums;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0 && nums[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && nums[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a === 198 && b === 51 && nums[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && nums[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved

  return false;
}

export function isPrivateIpAddress(rawIp: string): boolean {
  const ip = stripHostnameBrackets(rawIp).split('%')[0].toLowerCase();
  if (!ip) return true;

  const ipType = net.isIP(ip);
  if (ipType === 4) {
    return isIpv4PrivateOrReserved(ip);
  }
  if (ipType === 6) {
    if (ip === '::' || ip === '::1') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (ip.startsWith('::ffff:')) {
      const rest = ip.slice('::ffff:'.length);
      if (net.isIP(rest) === 4) {
        return isIpv4PrivateOrReserved(rest);
      }
      const hexParts = rest.split(':');
      if (hexParts.length === 2) {
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isIpv4PrivateOrReserved(v4);
        }
      }
    }
    // Unique local (fc00::/7) and link-local (fe80::/10)
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(ip) || /^fe[89ab][0-9a-f]:/i.test(ip)) {
      return true;
    }
    return false;
  }

  return true;
}

export function isPublicHttpUrl(rawUrl: string): URL | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    return null;
  }
  const host = stripHostnameBrackets(parsed.hostname).toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return null;
  }
  if (net.isIP(host) && isPrivateIpAddress(host)) {
    return null;
  }
  return parsed;
}

export function isAllowedCorsOrigin(origin?: string | null): string | null {
  if (!origin) return null;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === 'ryuxy.app' ||
    host.endsWith('.ryuxy.app') ||
    host.endsWith('.run.app') ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    parsed.protocol === 'capacitor:'
  ) {
    return origin;
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      if (new URL(appUrl).origin === parsed.origin) {
        return origin;
      }
    } catch {
      // ignore invalid APP_URL
    }
  }
  return null;
}

export function detectServerAiProvider(
  rawProvider: string,
  apiKey?: string,
  rawBaseUrl?: string
): ServerAiProvider {
  const normalized = (rawProvider || '').trim().toLowerCase();
  if (normalized === 'gemini') return 'gemini';
  if (normalized === 'openrouter') return 'openrouter';
  if (normalized === 'custom' || normalized === 'openai') return 'custom';

  const key = (apiKey || '').trim();
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-') || (rawBaseUrl || '').trim().length > 0) return 'custom';
  return 'gemini';
}

export function resolveAiConfigFromValues(params: {
  headerKey: string;
  bodyKey: string;
  envGeminiKey: string;
  rawProvider: string;
  rawModel: string;
  rawBaseUrl: string;
  defaultGeminiModel: string;
}): ResolvedAiConfig | null {
  const userKey = (params.headerKey || params.bodyKey || '').trim();
  const apiKey = userKey || (params.envGeminiKey || '').trim();
  if (!apiKey) return null;

  const rawProvider = (params.rawProvider || 'auto').trim().toLowerCase();
  if (
    rawProvider &&
    rawProvider !== 'auto' &&
    rawProvider !== 'gemini' &&
    rawProvider !== 'openrouter' &&
    rawProvider !== 'custom' &&
    rawProvider !== 'openai'
  ) {
    throw new Error('Unsupported AI provider.');
  }

  const provider = detectServerAiProvider(rawProvider, apiKey, params.rawBaseUrl);
  const cleanModel = (params.rawModel || '').trim().slice(0, 120);
  const defaultModel =
    provider === 'openrouter'
      ? 'openrouter/free'
      : provider === 'custom'
      ? 'gpt-4o-mini'
      : params.defaultGeminiModel;

  const rawBase = (params.rawBaseUrl || '').trim();
  let validatedBaseUrl: string | undefined;
  if (rawBase && provider === 'custom') {
    const parsed = isPublicHttpUrl(rawBase);
    if (!parsed) {
      throw new Error('Custom AI Base URL must be a valid public HTTP/HTTPS URL.');
    }
    validatedBaseUrl = parsed.toString().replace(/\/+$/, '');
  }

  return {
    provider,
    apiKey,
    model: cleanModel || defaultModel,
    ...(validatedBaseUrl ? {baseUrl: validatedBaseUrl} : {}),
  };
}

export function isGraphqlMutation(query: string): boolean {
  const stripped = (query || '')
    .replace(/#[^\n\r]*/g, ' ')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
  return /^\s*(?:mutation\b)/i.test(stripped) || /(?:^|\s|\})mutation\b/i.test(stripped);
}

export function isTrustedAudioHost(hostname: string, trustedHosts: string[]): boolean {
  const host = stripHostnameBrackets(hostname).toLowerCase();
  if (!host) return false;
  for (const rawEntry of trustedHosts) {
    const entry = rawEntry.trim().toLowerCase();
    if (!entry) continue;
    if (host === entry || host.endsWith(`.${entry}`)) {
      return true;
    }
  }
  return (
    host === 'googlevideo.com' ||
    host.endsWith('.googlevideo.com') ||
    host === 'audius.co' ||
    host.endsWith('.audius.co')
  );
}

export function sanitizeReleaseTagForFilename(tag: string): string {
  const clean = (tag || 'latest')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+/, '')
    .slice(0, 48);
  return clean || 'latest';
}

export function validateSuwayomiImagePath(baseUrl: string, rawPath: string): URL | null {
  const clean = (rawPath || '').trim();
  if (!clean || !clean.startsWith('/api/') || clean.startsWith('//') || clean.includes('\\')) {
    return null;
  }
  try {
    const base = new URL(baseUrl);
    const resolved = new URL(clean, base);
    if (resolved.origin !== base.origin) return null;
    if (!resolved.pathname.startsWith('/api/') || resolved.pathname.includes('..')) {
      return null;
    }
    return resolved;
  } catch {
    return null;
  }
}

const TRUSTED_GITHUB_SOURCE_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'raw.githubusercontent.com',
]);

const TRUSTED_GITHUB_CDN_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'codeload.github.com',
]);

export function validateTrustedGithubExtensionUrl(
  rawUrl: string,
  kind: 'apk' | 'repo',
  isRedirect = false
): URL | null {
  const parsed = isPublicHttpUrl(rawUrl);
  if (!parsed || parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase();
  const allowedHosts = isRedirect ? TRUSTED_GITHUB_CDN_HOSTS : TRUSTED_GITHUB_SOURCE_HOSTS;
  if (!allowedHosts.has(host)) {
    return null;
  }

  if (kind === 'apk' && !isRedirect) {
    const lowerPath = parsed.pathname.toLowerCase();
    if (!lowerPath.endsWith('.apk') && !lowerPath.includes('/releases/')) {
      return null;
    }
  }

  return parsed;
}

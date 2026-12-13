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

function parseIpv6ToHextets(ip: string): number[] | null {
  let normalized = ip.toLowerCase();
  if (normalized.includes('.')) {
    const lastColon = normalized.lastIndexOf(':');
    if (lastColon === -1) return null;
    const v4Part = normalized.slice(lastColon + 1);
    if (net.isIP(v4Part) !== 4) return null;
    const octets = v4Part.split('.').map((p) => Number(p));
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  let groups: string[];
  if (halves.length === 2) {
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves[1] ? halves[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = normalized.split(':');
    if (groups.length !== 8) return null;
  }

  const hextets: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
    const val = Number.parseInt(g, 16);
    if (!Number.isInteger(val) || val < 0 || val > 0xffff) return null;
    hextets.push(val);
  }
  return hextets.length === 8 ? hextets : null;
}

export function isPrivateIpAddress(rawIp: string): boolean {
  const ip = stripHostnameBrackets(rawIp).split('%')[0].toLowerCase();
  if (!ip) return true;

  const ipType = net.isIP(ip);
  if (ipType === 4) {
    return isIpv4PrivateOrReserved(ip);
  }
  if (ipType === 6) {
    const h = parseIpv6ToHextets(ip);
    if (!h) return true;

    const [h0, h1, h2, h3, h4, h5] = h;
    const first96Zero = h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0;

    // ::/96 (includes :: unspecified, ::1 loopback, expanded 0:0:0:0:0:0:0:1, and deprecated IPv4-compatible)
    if (first96Zero) return true;

    // ::ffff:0:0/96 (IPv4-mapped IPv6 in compressed or expanded forms)
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
      return true;
    }

    // ::ffff:0:0:0/96 (IPv4-translated)
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0xffff && h5 === 0) {
      return true;
    }

    // 64:ff9b::/96 (NAT64 well-known prefix) and 64:ff9b:1::/48 (local-use NAT64)
    if (h0 === 0x0064 && h1 === 0xff9b && ((h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) || h2 === 0x0001)) {
      return true;
    }

    // 100::/64 (discard-only)
    if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;

    // 2001:db8::/32 (documentation)
    if (h0 === 0x2001 && h1 === 0x0db8) return true;

    // 2002::/16 (6to4)
    if (h0 === 0x2002) return true;

    // fc00::/7 (unique local addresses)
    if ((h0 & 0xfe00) === 0xfc00) return true;

    // fe80::/10 (link-local) and fec0::/10 (deprecated site-local)
    if ((h0 & 0xffc0) === 0xfe80 || (h0 & 0xffc0) === 0xfec0) return true;

    // ff00::/8 (multicast)
    if ((h0 & 0xff00) === 0xff00) return true;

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
  const host = stripHostnameBrackets(parsed.hostname).replace(/\.+$/, '').toLowerCase();
  if (
    !host ||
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
  const host = parsed.hostname.replace(/\.+$/, '').toLowerCase();
  const isProd = (process.env.NODE_ENV || '').trim().toLowerCase() === 'production';
  const isCapacitorOrigin =
    parsed.protocol === 'capacitor:' ||
    (parsed.protocol === 'https:' && host === 'localhost' && !parsed.port);
  const isLocalDevOrigin =
    !isProd && (host === 'localhost' || host === '127.0.0.1');

  if (
    isCapacitorOrigin ||
    isLocalDevOrigin ||
    host === 'ryuxy.app' ||
    host.endsWith('.ryuxy.app') ||
    (!isProd && host.endsWith('.run.app'))
  ) {
    return origin;
  }

  const allowedEnv = process.env.ALLOWED_ORIGINS || '';
  if (allowedEnv.trim()) {
    for (const rawEntry of allowedEnv.split(',')) {
      const entry = rawEntry.trim();
      if (!entry) continue;
      if (entry.includes('://')) {
        try {
          if (new URL(entry).origin === parsed.origin) {
            return origin;
          }
        } catch {
          // ignore malformed origin entry
        }
      } else if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        entry.toLowerCase() === host
      ) {
        return origin;
      }
    }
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
  const rawBase = (params.rawBaseUrl || '').trim();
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

  // Detect provider from explicit provider / user-supplied key / custom baseUrl only (never envGeminiKey)
  const provider = detectServerAiProvider(rawProvider, userKey, rawBase);
  const canUseEnvGeminiKey = provider === 'gemini' && rawBase.length === 0;
  const apiKey = userKey || (canUseEnvGeminiKey ? (params.envGeminiKey || '').trim() : '');
  if (!apiKey) return null;

  const cleanModel = (params.rawModel || '').trim().slice(0, 120);
  const defaultModel =
    provider === 'openrouter'
      ? 'openrouter/free'
      : provider === 'custom'
      ? 'gpt-4o-mini'
      : params.defaultGeminiModel;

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
  const src = query || '';
  const len = src.length;
  let i = 0;
  let braceDepth = 0;
  let parenDepth = 0;
  let expectDefinitionStart = true;

  while (i < len) {
    const ch = src[i];

    // GraphQL ignored tokens: Unicode BOM, whitespace, and commas
    if (
      ch === ' ' ||
      ch === '\t' ||
      ch === '\n' ||
      ch === '\r' ||
      ch === ',' ||
      ch === '\uFEFF'
    ) {
      i += 1;
      continue;
    }

    // Line comments (# ...)
    if (ch === '#') {
      while (i < len && src[i] !== '\n' && src[i] !== '\r') {
        i += 1;
      }
      continue;
    }

    // Block strings ("""...""") and regular strings ("...")
    if (ch === '"') {
      if (src.startsWith('"""', i)) {
        i += 3;
        while (i < len) {
          if (src.startsWith('\\"""', i)) {
            i += 4;
            continue;
          }
          if (src.startsWith('"""', i)) {
            i += 3;
            break;
          }
          i += 1;
        }
      } else {
        i += 1;
        while (i < len) {
          if (src[i] === '\\') {
            i += 2;
            continue;
          }
          if (src[i] === '"' || src[i] === '\n' || src[i] === '\r') {
            i += 1;
            break;
          }
          i += 1;
        }
      }
      continue;
    }

    if (ch === '{') {
      braceDepth += 1;
      expectDefinitionStart = false;
      i += 1;
      continue;
    }

    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      if (braceDepth === 0 && parenDepth === 0) {
        expectDefinitionStart = true;
      }
      i += 1;
      continue;
    }

    if (ch === '(') {
      parenDepth += 1;
      i += 1;
      continue;
    }

    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      i += 1;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i += 1;
      while (i < len && /[A-Za-z0-9_]/.test(src[i])) {
        i += 1;
      }
      const word = src.slice(start, i);
      if (braceDepth === 0 && parenDepth === 0 && expectDefinitionStart) {
        const lower = word.toLowerCase();
        if (lower === 'mutation' || lower === 'subscription') {
          return true;
        }
        expectDefinitionStart = false;
      }
      continue;
    }

    i += 1;
  }

  return false;
}

export function isTrustedAudioHost(hostname: string, trustedHosts: string[]): boolean {
  const host = stripHostnameBrackets(hostname).replace(/\.+$/, '').toLowerCase();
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
    host.endsWith('.audius.co') ||
    host === 'itunes.apple.com' ||
    host.endsWith('.itunes.apple.com') ||
    host === 'mzstatic.com' ||
    host.endsWith('.mzstatic.com')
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

  const host = parsed.hostname.replace(/\.+$/, '').toLowerCase();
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

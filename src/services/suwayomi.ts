import {
  CountryCode,
  MangaChapter,
  MangaPage,
  MediaFormat,
  SuwayomiExtension,
  SuwayomiExtensionRepo,
} from '../types/anime';
import {apiUrl} from './appMeta';

export const DEFAULT_KEIYOUSHI_REPO: SuwayomiExtensionRepo = {
  id: 'keiyoushi-default',
  name: 'Keiyoushi Extensions (Default)',
  url: 'https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.min.json',
  isDefault: true,
};

interface RawKeiyoushiEntry {
  name?: string;
  n?: string;
  pkg?: string;
  p?: string;
  apk?: string;
  a?: string;
  lang?: string;
  l?: string;
  version?: string;
  v?: string;
  nsfw?: number;
  obs?: number | boolean;
  obsolete?: number | boolean;
  sources?: {id?: string; i?: string; name?: string; n?: string; lang?: string; baseUrl?: string}[];
  s?: {id?: string; i?: string; name?: string; n?: string; lang?: string; baseUrl?: string}[];
}

const SUWAYOMI_MANHWA_ONLY_KEYWORDS = [
  'asura',
  'reaper',
  'flame',
  'luminous',
  'void',
  'manhwa',
  'toonily',
  'webtoon',
];

function isJapaneseMangaContext(
  countryOfOrigin?: CountryCode | null,
  mediaFormat?: MediaFormat | null
): boolean {
  if (countryOfOrigin === 'JP') return true;
  if (!countryOfOrigin && (mediaFormat === 'MANGA' || mediaFormat === 'ONE_SHOT' || mediaFormat === 'NOVEL')) {
    return true;
  }
  return false;
}

function normTitle(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'the', 'of', 'and', 'a', 'an', 'to', 'in', 'on', 'no', 'ga', 'wa', 'wo', 'ni', 'de', 'is', 'my',
]);

function matchesStrictTitle(queries: string[], candidateTitle: string): boolean {
  const c = normTitle(candidateTitle);
  if (!c) return false;
  const cAll = c.split(' ').filter(Boolean);
  const cMeaning = cAll.filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  const cSet = new Set(cMeaning.length > 0 ? cMeaning : cAll);

  for (const rawQ of queries) {
    const q = normTitle(rawQ);
    if (!q) continue;
    if (q === c || (q.length >= 4 && c.startsWith(`${q} `))) return true;
    const qAll = q.split(' ').filter(Boolean);
    const qMeaning = qAll.filter((t) => t.length >= 2 && !STOPWORDS.has(t));
    const qTokens = qMeaning.length > 0 ? qMeaning : qAll;
    const hits = qTokens.filter((t) => cSet.has(t)).length;
    if (qTokens.length <= 2 ? hits === qTokens.length : hits / qTokens.length >= 0.75) {
      return true;
    }
  }
  return false;
}

export async function pingSuwayomiServer(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/suwayomi/ping'), {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as {ok?: boolean; online?: boolean};
    return Boolean(json.ok && (json.online ?? true));
  } catch {
    return false;
  }
}

export async function querySuwayomiGraphQL<T = unknown>(
  query: string,
  variables?: Record<string, unknown>,
  options?: {timeoutMs?: number; onStatus?: (msg: string) => void}
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetch(apiUrl('/api/suwayomi/graphql'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query, variables: variables ?? {}}),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const json = (await res.json()) as {ok?: boolean; data?: T; errors?: {message?: string}[]; error?: string};
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `Suwayomi returned ${res.status}`);
      }
      if (json.errors?.length) {
        throw new Error(json.errors[0]?.message || 'Suwayomi GraphQL error');
      }
      return json.data as T;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const mayBeSleeping =
        msg.includes('502') ||
        msg.includes('503') ||
        msg.includes('504') ||
        msg.includes('timeout') ||
        msg.includes('aborted') ||
        msg.includes('failed to fetch');
      if (attempt === 1 && mayBeSleeping) {
        options?.onStatus?.('Waking up server...');
        await pingSuwayomiServer();
        await new Promise((r) => setTimeout(r, 1400));
        continue;
      }
      throw err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Suwayomi request failed.');
}

export function suwayomiImageProxyUrl(rawPathOrUrl: string): string {
  const trimmed = (rawPathOrUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return apiUrl(`/api/suwayomi/image?path=${encodeURIComponent(normalizedPath)}`);
}

function getRepoBaseUrl(repoUrl: string): string {
  return repoUrl
    .trim()
    .replace(/\/index(\.min)?\.json(\?.*)?$/i, '')
    .replace(/\/+$/, '');
}

function repoBaseIconUrl(repoUrl: string, pkgName: string): string {
  try {
    const clean = getRepoBaseUrl(repoUrl);
    return clean ? `${clean}/icon/${pkgName}.png` : '';
  } catch {
    return '';
  }
}

function repoApkUrl(repoUrl: string, apkName: string): string {
  const cleanApk = apkName.trim().replace(/^\/+/, '');
  if (!cleanApk) return '';
  if (/^https?:\/\//i.test(cleanApk)) return cleanApk;
  const cleanBase = getRepoBaseUrl(repoUrl);
  return cleanBase ? `${cleanBase}/apk/${cleanApk}` : '';
}

export function normalizeExtensionRepoUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split('/').filter(Boolean);

    if (host === 'github.com' && parts.length >= 2) {
      const owner = parts[0];
      const repo = parts[1].replace(/\.git$/i, '');
      const mode = parts[2];
      if ((mode === 'tree' || mode === 'blob') && parts.length >= 4) {
        const branch = parts[3];
        const rest = parts.slice(4);
        const restPath = rest.join('/').replace(/\/+$/, '');
        if (/\.json$/i.test(restPath)) {
          return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${restPath}`;
        }
        return restPath
          ? `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${restPath}/index.min.json`
          : `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/index.min.json`;
      }
      return `https://raw.githubusercontent.com/${owner}/${repo}/repo/index.min.json`;
    }

    if (host === 'raw.githubusercontent.com' && parts.length >= 3 && !/\.json$/i.test(parsed.pathname)) {
      return `${trimmed.replace(/\/+$/, '')}/index.min.json`;
    }

    return trimmed;
  } catch {
    return trimmed;
  }
}

export function deriveExtensionRepoName(rawUrl: string): string {
  const normalized = normalizeExtensionRepoUrl(rawUrl);
  const trimmed = (normalized || rawUrl || '').trim();
  if (!trimmed) return 'Custom Repo';
  if (trimmed === DEFAULT_KEIYOUSHI_REPO.url) {
    return DEFAULT_KEIYOUSHI_REPO.name;
  }
  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname
      .replace(/\/index(\.min)?\.json$/i, '')
      .split('/')
      .filter(Boolean);

    if (parsed.hostname === 'raw.githubusercontent.com' && segments.length >= 2) {
      const [owner, repo, branchOrRest] = segments;
      if (
        branchOrRest &&
        !['main', 'master', 'repo', 'builds'].includes(branchOrRest.toLowerCase())
      ) {
        return `${owner}/${repo} (${branchOrRest})`.slice(0, 60);
      }
      return `${owner}/${repo}`.slice(0, 60);
    }

    if (parsed.hostname === 'github.com' && segments.length >= 2) {
      return `${segments[0]}/${segments[1]}`.slice(0, 60);
    }

    if (segments.length > 0) {
      return `${parsed.hostname}/${segments.slice(0, 2).join('/')}`.slice(0, 60);
    }

    return parsed.hostname.slice(0, 60);
  } catch {
    return 'Custom Repo';
  }
}

function buildRepoCandidateUrls(repoUrl: string): string[] {
  const primary = normalizeExtensionRepoUrl(repoUrl);
  const candidates = [primary];
  try {
    const u = new URL(primary);
    const parts = u.pathname.split('/').filter(Boolean);
    if (
      u.hostname === 'raw.githubusercontent.com' &&
      parts.length >= 4 &&
      parts[parts.length - 1] === 'index.min.json'
    ) {
      const [owner, repo, branch] = parts;
      if (branch === 'repo') {
        candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/main/index.min.json`);
        candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/master/index.min.json`);
      }
    }
  } catch {
    // ignore invalid URL
  }
  return Array.from(new Set(candidates.filter(Boolean)));
}

async function fetchSingleRepoEntries(repoUrl: string): Promise<RawKeiyoushiEntry[]> {
  const candidateUrls = buildRepoCandidateUrls(repoUrl);

  // Try direct fetch first (works on GitHub raw & permissive CORS repos even if Suwayomi proxy is offline)
  for (const candidateUrl of candidateUrls) {
    try {
      const directRes = await fetch(candidateUrl, {
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(8000),
      });
      if (directRes.ok) {
        const json = (await directRes.json()) as unknown;
        if (Array.isArray(json)) return json as RawKeiyoushiEntry[];
      }
    } catch {
      // Try next branch candidate or backend proxy
    }
  }

  for (const candidateUrl of candidateUrls) {
    try {
      const proxyRes = await fetch(
        apiUrl(`/api/suwayomi/repo-index?url=${encodeURIComponent(candidateUrl)}`),
        {
          headers: {Accept: 'application/json'},
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!proxyRes.ok) continue;
      const payload = (await proxyRes.json()) as {ok?: boolean; entries?: RawKeiyoushiEntry[]} | RawKeiyoushiEntry[];
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.entries)) return payload.entries;
    } catch {
      // ignore unreachable custom repo
    }
  }

  return [];
}

export async function fetchExtensionRepoCatalog(
  repos: SuwayomiExtensionRepo[]
): Promise<SuwayomiExtension[]> {
  const activeRepos = repos.length > 0 ? repos : [DEFAULT_KEIYOUSHI_REPO];
  const merged = new Map<string, SuwayomiExtension>();

  const results = await Promise.allSettled(
    activeRepos.map(async (repo) => {
      const raw = await fetchSingleRepoEntries(repo.url);
      return {repo, raw};
    })
  );

  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    const {repo, raw} = res.value;
    for (const item of raw) {
      if (!item || item.obs || item.obsolete) continue;
      const pkgName = (item.pkg || item.p || '').trim();
      const rawName = (item.name || item.n || '').trim();
      if (!pkgName || !rawName) continue;
      if (/^(outdated app|update to mihon)/i.test(rawName)) continue;

      const cleanName = rawName.replace(/^Tachiyomi:\s*/i, '').trim();
      const apkName = (item.apk || item.a || '').trim();
      const apkUrl = repoApkUrl(repo.url, apkName);
      const srcList = item.sources ?? item.s ?? [];
      const parsedEntry: SuwayomiExtension = {
        pkgName,
        name: cleanName,
        lang: (item.lang || item.l || 'en').toLowerCase(),
        versionName: item.version || item.v || '',
        apkName,
        apkUrl,
        iconUrl: repoBaseIconUrl(repo.url, pkgName),
        repoUrl: repo.url,
        isNsfw: Boolean(item.nsfw && Number(item.nsfw) > 0),
        sourceIds: Array.isArray(srcList)
          ? srcList
              .map((s) => (s && (s.id || s.i) ? String(s.id || s.i) : ''))
              .filter(Boolean)
          : [],
      };
      // Preserve custom repo entries or newer versions if duplicate pkg exists across repos
      merged.set(pkgName, parsedEntry);
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchInstalledSuwayomiExtensions(
  onStatus?: (msg: string) => void
): Promise<SuwayomiExtension[]> {
  try {
    const data = await querySuwayomiGraphQL<{
      extensions?: {
        nodes?: {
          pkgName: string;
          name: string;
          lang: string;
          versionName?: string;
          iconUrl?: string;
          isInstalled?: boolean;
          hasUpdate?: boolean;
          isObsolete?: boolean;
          isNsfw?: boolean;
          repo?: string | null;
        }[];
      };
    }>(
      `
      query GetInstalledExtensions {
        extensions(condition: { isInstalled: true }) {
          nodes {
            pkgName
            name
            lang
            versionName
            iconUrl
            isInstalled
            hasUpdate
            isObsolete
            isNsfw
            repo
          }
        }
      }
      `,
      {},
      {timeoutMs: 8000, onStatus}
    );

    const nodes = data?.extensions?.nodes ?? [];
    return nodes.map((n) => ({
      pkgName: n.pkgName,
      name: n.name.replace(/^Tachiyomi:\s*/i, ''),
      lang: (n.lang || 'en').toLowerCase(),
      versionName: n.versionName,
      iconUrl: n.iconUrl ? suwayomiImageProxyUrl(n.iconUrl) : '',
      isInstalled: Boolean(n.isInstalled),
      hasUpdate: Boolean(n.hasUpdate),
      isObsolete: Boolean(n.isObsolete),
      isNsfw: Boolean(n.isNsfw),
      repoUrl: n.repo || undefined,
    }));
  } catch {
    return [];
  }
}

export async function ensureSuwayomiRepoAdded(repoUrl: string): Promise<void> {
  const cleanUrl = repoUrl.trim();
  if (!cleanUrl) return;
  try {
    let existing: string[] = [];
    try {
      const current = await querySuwayomiGraphQL<{
        settings?: {extensionRepos?: string[]};
      }>(
        `
        query GetExtensionRepos {
          settings {
            extensionRepos
          }
        }
        `,
        {},
        {timeoutMs: 6000}
      );
      existing = (current?.settings?.extensionRepos ?? []).filter(Boolean);
    } catch {
      existing = [];
    }

    const nextRepos = Array.from(
      new Set([DEFAULT_KEIYOUSHI_REPO.url, ...existing, cleanUrl])
    );

    await querySuwayomiGraphQL(
      `
      mutation SetRepos($repos: [String!]) {
        setSettings(input: { settings: { extensionRepos: $repos } }) {
          settings { extensionRepos }
        }
      }
      `,
      {repos: nextRepos},
      {timeoutMs: 7000}
    );
  } catch {
    // non-fatal if Suwayomi already has repo or uses default settings mutation naming
  }
}

export async function installSuwayomiExtension(
  pkgName: string,
  repoUrl?: string,
  onStatus?: (msg: string) => void,
  apkUrl?: string
): Promise<boolean> {
  onStatus?.('Waking Suwayomi server...');
  try {
    const res = await fetch(apiUrl('/api/suwayomi/install'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        pkgName,
        repoUrl: repoUrl || DEFAULT_KEIYOUSHI_REPO.url,
        ...(apkUrl ? {apkUrl} : {}),
      }),
      signal: AbortSignal.timeout(45000),
    });

    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      installed?: boolean;
      wakingUp?: boolean;
      error?: string;
    };

    if (res.ok && json.ok && json.installed) {
      return true;
    }

    throw new Error(
      json.error ||
        (json.wakingUp
          ? 'Suwayomi server is still waking up. Wait a few seconds and tap Install again.'
          : 'Suwayomi could not confirm installation for this extension.')
    );
  } catch (err) {
    if (err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message)) {
      throw new Error('Could not reach Ryuxy backend proxy to wake Suwayomi. Please retry in a moment.');
    }
    throw err;
  }
}

export async function uninstallSuwayomiExtension(
  pkgName: string,
  onStatus?: (msg: string) => void
): Promise<boolean> {
  const data = await querySuwayomiGraphQL<{
    updateExtension?: {extension?: {pkgName: string; isInstalled?: boolean}};
  }>(
    `
    mutation UninstallExtension($pkgName: String!) {
      updateExtension(input: { id: $pkgName, patch: { uninstall: true } }) {
        extension {
          pkgName
          isInstalled
        }
      }
    }
    `,
    {pkgName},
    {timeoutMs: 10000, onStatus}
  );
  const ext = data?.updateExtension?.extension;
  return ext ? ext.isInstalled === false : true;
}

export async function syncSavedExtensionsOnBoot(
  savedPkgNames: string[],
  repos: SuwayomiExtensionRepo[]
): Promise<void> {
  if (!savedPkgNames.length) return;
  try {
    const installed = await fetchInstalledSuwayomiExtensions();
    const installedSet = new Set(installed.map((e) => e.pkgName));
    const missing = savedPkgNames.filter((pkg) => !installedSet.has(pkg));
    if (missing.length === 0) return;

    const customUrls = repos.filter((r) => !r.isDefault).map((r) => r.url);
    if (customUrls.length > 0) {
      await querySuwayomiGraphQL(
        `
        mutation SetExtensionRepos($repos: [String!]) {
          setSettings(input: { settings: { extensionRepos: $repos } }) {
            settings { extensionRepos }
          }
        }
        `,
        {repos: [DEFAULT_KEIYOUSHI_REPO.url, ...customUrls]}
      ).catch(() => undefined);
    }

    for (const pkg of missing.slice(0, 8)) {
      await installSuwayomiExtension(pkg).catch(() => undefined);
    }
  } catch {
    // non-blocking auto-reinstall
  }
}

export interface SuwayomiSourceInfo {
  id: string;
  name: string;
  displayName: string;
  lang: string;
  iconUrl?: string;
}

export async function fetchSuwayomiSources(
  installedFilterPkgNames?: string[],
  options?: {countryOfOrigin?: CountryCode | null; mediaFormat?: MediaFormat | null}
): Promise<SuwayomiSourceInfo[]> {
  try {
    const data = await querySuwayomiGraphQL<{
      sources?: {
        nodes?: {
          id: string;
          name: string;
          displayName: string;
          lang: string;
          iconUrl?: string;
          extension?: {pkgName?: string; isInstalled?: boolean};
        }[];
      };
    }>(
      `
      query GetSources {
        sources {
          nodes {
            id
            name
            displayName
            lang
            iconUrl
            extension {
              pkgName
              isInstalled
            }
          }
        }
      }
      `,
      {},
      {timeoutMs: 8000}
    );

    const isJpManga = isJapaneseMangaContext(options?.countryOfOrigin, options?.mediaFormat);
    const allowedSet =
      installedFilterPkgNames && installedFilterPkgNames.length > 0
        ? new Set(installedFilterPkgNames)
        : null;

    return (data?.sources?.nodes ?? [])
      .filter((s) => s.extension?.isInstalled !== false)
      .filter((s) => (allowedSet && s.extension?.pkgName ? allowedSet.has(s.extension.pkgName) : true))
      .filter((s) => s.lang === 'en' || s.lang === 'all')
      .filter((s) => {
        if (!isJpManga) return true;
        const lower = `${s.name} ${s.displayName}`.toLowerCase();
        return !SUWAYOMI_MANHWA_ONLY_KEYWORDS.some((kw) => lower.includes(kw));
      })
      .map((s) => ({
        id: String(s.id),
        name: s.name,
        displayName: s.displayName || s.name,
        lang: s.lang,
        iconUrl: s.iconUrl ? suwayomiImageProxyUrl(s.iconUrl) : '',
      }));
  } catch {
    return [];
  }
}

export async function fetchSuwayomiChaptersForSource(
  sourceId: string,
  sourceName: string,
  titles: string[]
): Promise<MangaChapter[]> {
  const uniqueTitles = Array.from(new Set(titles.map((t) => t.trim()).filter(Boolean))).slice(0, 3);
  if (!uniqueTitles.length) return [];

  for (const queryTitle of uniqueTitles) {
    try {
      const searchData = await querySuwayomiGraphQL<{
        fetchSourceManga?: {
          mangas?: {id: number; title: string; realUrl?: string}[];
        };
      }>(
        `
        mutation SearchSource($source: LongString!, $query: String!) {
          fetchSourceManga(input: { source: $source, type: SEARCH, page: 1, query: $query }) {
            mangas {
              id
              title
              realUrl
            }
          }
        }
        `,
        {source: sourceId, query: queryTitle},
        {timeoutMs: 8000}
      );

      const candidates = searchData?.fetchSourceManga?.mangas ?? [];
      const matched = candidates.find((m) => matchesStrictTitle(uniqueTitles, m.title));
      if (!matched) continue;

      const chData = await querySuwayomiGraphQL<{
        fetchChapters?: {
          chapters?: {
            id: number;
            name: string;
            chapterNumber: number;
            uploadDate?: string;
            scanlator?: string | null;
            realUrl?: string | null;
            pageCount?: number;
          }[];
        };
      }>(
        `
        mutation FetchChapters($mangaId: Int!) {
          fetchChapters(input: { mangaId: $mangaId }) {
            chapters {
              id
              name
              chapterNumber
              uploadDate
              scanlator
              realUrl
              pageCount
            }
          }
        }
        `,
        {mangaId: matched.id},
        {timeoutMs: 8000}
      );

      const rawChapters = chData?.fetchChapters?.chapters ?? [];
      if (rawChapters.length === 0) continue;

      return rawChapters
        .map((ch) => {
          const chNumStr =
            typeof ch.chapterNumber === 'number' && ch.chapterNumber >= 0
              ? String(ch.chapterNumber)
              : 'Oneshot';
          return {
            id: `suw_${ch.id}`,
            chapterNumber: chNumStr,
            numericChapter: typeof ch.chapterNumber === 'number' ? ch.chapterNumber : null,
            label: ch.name || `Chapter ${chNumStr}`,
            url: ch.realUrl || `suwayomi://manga/${matched.id}/chapter/${ch.id}`,
            pagesCount: ch.pageCount,
            scanlationGroup: ch.scanlator || sourceName,
            publishedAt: ch.uploadDate,
            source: 'suwayomi' as const,
            suwayomiMangaId: matched.id,
            suwayomiChapterId: ch.id,
          };
        })
        .sort((a, b) => {
          if (a.numericChapter !== null && b.numericChapter !== null) {
            return a.numericChapter - b.numericChapter;
          }
          return a.chapterNumber.localeCompare(b.chapterNumber);
        });
    } catch {
      // Try next title variant, never loop endlessly
    }
  }

  return [];
}

export async function fetchSuwayomiChapterPages(suwayomiChapterId: number): Promise<MangaPage[]> {
  const data = await querySuwayomiGraphQL<{
    fetchChapterPages?: {
      pages?: string[];
    };
  }>(
    `
    mutation FetchPages($chapterId: Int!) {
      fetchChapterPages(input: { chapterId: $chapterId }) {
        pages
      }
    }
    `,
    {chapterId: suwayomiChapterId},
    {timeoutMs: 8000}
  );

  const rawPages = data?.fetchChapterPages?.pages ?? [];
  return rawPages.map((p, idx) => ({
    index: idx + 1,
    imageUrl: suwayomiImageProxyUrl(p),
    rawUrl: p,
  }));
}

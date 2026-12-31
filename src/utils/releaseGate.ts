export const MONARCH_UID = 'Y1vwuMwaLOOAoz5cbXr6TDdi5Hr1';
export const RELEASE_GATE_COLLECTION = 'app_config';
export const RELEASE_GATE_DOC_ID = 'release_gate';
export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MANDATORY_UPDATE_WINDOW_DAYS = 15;
export const MANDATORY_UPDATE_WINDOW_MS = MANDATORY_UPDATE_WINDOW_DAYS * MS_PER_DAY;
export const COUNTDOWN_WARNING_DAYS = 5;
export const RYUXY_PUBLIC_WEBSITE_URL = 'https://ryuxyapp.vercel.app/';

export interface ReleaseGateDoc {
  approvedTag: string;
  approvedVersion: string;
  approvedApkUrl: string;
  approvedApkSizeBytes?: number;
  approvedApkSha256?: string;
  releaseNotes: string;
  approvedAt: number;
  approvedBy: string;
}

export interface MandatoryUpdateEvaluation {
  updateAvailable: boolean;
  isLocked: boolean;
  isExempt: boolean;
  showCountdown: boolean;
  daysRemaining: number;
  elapsedDays: number;
  requiredTag: string;
  requiredVersion: string;
}

export function normalizeSemverTag(raw?: string | null): string {
  const cleaned = (raw || '').trim().replace(/^v/i, '').split('+')[0];
  return cleaned;
}

export function compareSemverTags(latestTag: string, currentTag: string): number {
  const parse = (raw: string) => {
    const cleaned = normalizeSemverTag(raw);
    const dashIdx = cleaned.indexOf('-');
    const coreStr = dashIdx >= 0 ? cleaned.slice(0, dashIdx) : cleaned;
    const preStr = dashIdx >= 0 ? cleaned.slice(dashIdx + 1) : '';
    const core = coreStr
      .split('.')
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
    const pre = preStr
      ? preStr.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p.toLowerCase()))
      : [];
    return { core, pre };
  };

  const a = parse(latestTag);
  const b = parse(currentTag);
  const len = Math.max(a.core.length, b.core.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = a.core[i] ?? 0;
    const vb = b.core[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }

  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;

  const preLen = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < preLen; i += 1) {
    const pa = a.pre[i];
    const pb = b.pre[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    if (pa === pb) continue;
    if (typeof pa === 'number' && typeof pb === 'number') return pa > pb ? 1 : -1;
    if (typeof pa === 'number') return -1;
    if (typeof pb === 'number') return 1;
    return pa > pb ? 1 : -1;
  }
  return 0;
}

export function isLocalOrPreviewHost(hostname?: string | null): boolean {
  const host = (hostname || '').trim().toLowerCase();
  if (!host) return false;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local')
  ) {
    return true;
  }
  if (
    host.endsWith('.run.app') ||
    host.endsWith('.googleusercontent.com') ||
    host.includes('aistudio') ||
    host.includes('ai.studio')
  ) {
    return true;
  }
  return false;
}

export function isMonarchUid(uid?: string | null): boolean {
  return Boolean(uid && uid.trim() === MONARCH_UID);
}

export function parseReleaseGateDoc(raw: unknown): ReleaseGateDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const approvedTag = typeof r.approvedTag === 'string' ? r.approvedTag.trim() : '';
  const approvedVersion =
    typeof r.approvedVersion === 'string'
      ? r.approvedVersion.trim()
      : normalizeSemverTag(approvedTag);
  const approvedApkUrl =
    typeof r.approvedApkUrl === 'string' ? r.approvedApkUrl.trim() : '';
  const approvedApkSizeBytes =
    typeof r.approvedApkSizeBytes === 'number' &&
    Number.isFinite(r.approvedApkSizeBytes) &&
    r.approvedApkSizeBytes > 0
      ? Math.round(r.approvedApkSizeBytes)
      : undefined;
  const rawSha =
    typeof r.approvedApkSha256 === 'string' ? r.approvedApkSha256.trim().toLowerCase() : '';
  const approvedApkSha256 = /^[0-9a-f]{64}$/.test(rawSha) ? rawSha : undefined;
  const releaseNotes = typeof r.releaseNotes === 'string' ? r.releaseNotes : '';
  const approvedBy = typeof r.approvedBy === 'string' ? r.approvedBy : '';
  const approvedAt =
    typeof r.approvedAt === 'number' && Number.isFinite(r.approvedAt) && r.approvedAt > 0
      ? r.approvedAt
      : 0;

  if (!approvedTag && !approvedVersion) return null;
  return {
    approvedTag: approvedTag || `v${approvedVersion}`,
    approvedVersion: approvedVersion || normalizeSemverTag(approvedTag),
    approvedApkUrl,
    ...(approvedApkSizeBytes !== undefined ? { approvedApkSizeBytes } : {}),
    ...(approvedApkSha256 !== undefined ? { approvedApkSha256 } : {}),
    releaseNotes,
    approvedAt,
    approvedBy,
  };
}

export function evaluateMandatoryUpdateStatus(params: {
  installedVersion: string;
  gate: ReleaseGateDoc | null;
  isMonarch: boolean;
  hostname?: string | null;
  nowMs?: number;
}): MandatoryUpdateEvaluation {
  const {
    installedVersion,
    gate,
    isMonarch,
    hostname = '',
    nowMs = Date.now(),
  } = params;

  const isExempt = isMonarch || isLocalOrPreviewHost(hostname);
  if (!gate || (!gate.approvedVersion && !gate.approvedTag)) {
    return {
      updateAvailable: false,
      isLocked: false,
      isExempt,
      showCountdown: false,
      daysRemaining: MANDATORY_UPDATE_WINDOW_DAYS,
      elapsedDays: 0,
      requiredTag: '',
      requiredVersion: '',
    };
  }

  const requiredVersion = gate.approvedVersion || normalizeSemverTag(gate.approvedTag);
  const requiredTag = gate.approvedTag || `v${requiredVersion}`;
  const isOutdated = compareSemverTags(requiredVersion, installedVersion) > 0;

  if (!isOutdated) {
    return {
      updateAvailable: false,
      isLocked: false,
      isExempt,
      showCountdown: false,
      daysRemaining: MANDATORY_UPDATE_WINDOW_DAYS,
      elapsedDays: 0,
      requiredTag,
      requiredVersion,
    };
  }

  // Fail open if approvedAt timestamp is missing/invalid
  if (!Number.isFinite(gate.approvedAt) || gate.approvedAt <= 0) {
    return {
      updateAvailable: true,
      isLocked: false,
      isExempt,
      showCountdown: false,
      daysRemaining: MANDATORY_UPDATE_WINDOW_DAYS,
      elapsedDays: 0,
      requiredTag,
      requiredVersion,
    };
  }

  const elapsedMs = Math.max(0, nowMs - gate.approvedAt);
  const elapsedDays = Math.floor(elapsedMs / MS_PER_DAY);
  const remainingMs = Math.max(0, MANDATORY_UPDATE_WINDOW_MS - elapsedMs);
  const daysRemaining = elapsedMs >= MANDATORY_UPDATE_WINDOW_MS ? 0 : Math.ceil(remainingMs / MS_PER_DAY);
  const isLocked = !isExempt && elapsedMs >= MANDATORY_UPDATE_WINDOW_MS;
  const showCountdown = !isLocked && daysRemaining <= COUNTDOWN_WARNING_DAYS;

  return {
    updateAvailable: true,
    isLocked,
    isExempt,
    showCountdown,
    daysRemaining,
    elapsedDays,
    requiredTag,
    requiredVersion,
  };
}

export function isStagedBuildNewer(
  latestGithubTag?: string | null,
  gateApprovedTag?: string | null
): boolean {
  const latest = normalizeSemverTag(latestGithubTag);
  if (!latest) return false;
  const approved = normalizeSemverTag(gateApprovedTag);
  if (!approved) return true;
  return compareSemverTags(latest, approved) > 0;
}

export function buildReleaseGatePayload(params: {
  tagName: string;
  apkUrl: string;
  apkSizeBytes?: number;
  apkSha256?: string;
  releaseNotes: string;
  approvedBy: string;
  nowMs?: number;
}): ReleaseGateDoc {
  const cleanTag = params.tagName.trim();
  const approvedTag = cleanTag.startsWith('v') || cleanTag.startsWith('V')
    ? `v${cleanTag.slice(1)}`
    : `v${cleanTag}`;
  const validSize =
    typeof params.apkSizeBytes === 'number' &&
    Number.isFinite(params.apkSizeBytes) &&
    params.apkSizeBytes > 0
      ? Math.round(params.apkSizeBytes)
      : undefined;
  const cleanSha =
    typeof params.apkSha256 === 'string' ? params.apkSha256.trim().toLowerCase() : '';
  const validSha = /^[0-9a-f]{64}$/.test(cleanSha) ? cleanSha : undefined;
  return {
    approvedTag,
    approvedVersion: normalizeSemverTag(approvedTag),
    approvedApkUrl: params.apkUrl.trim(),
    ...(validSize !== undefined ? { approvedApkSizeBytes: validSize } : {}),
    ...(validSha !== undefined ? { approvedApkSha256: validSha } : {}),
    releaseNotes: params.releaseNotes.slice(0, 4000),
    approvedAt: params.nowMs ?? Date.now(),
    approvedBy: params.approvedBy.trim(),
  };
}

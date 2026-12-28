// Check for updates against GitHub Releases (HTTPS only, hardcoded repo, pure TypeScript).

export const LATEST_RELEASE_API = 'https://api.github.com/repos/rodanr/PocketRemote/releases/latest';
const ALLOWED_PREFIX = 'https://github.com/rodanr/PocketRemote/';

export interface UpdateInfo {
  version: string;
  /** Direct APK asset download URL when present, otherwise the GitHub release page. */
  downloadUrl: string;
  releaseUrl: string;
}

export type UpdateResult =
  | { kind: 'up_to_date' }
  | { kind: 'available'; info: UpdateInfo }
  | { kind: 'failed'; message: string };

export function parseSemver(raw: string): [number, number, number] | null {
  const s = raw.trim().replace(/^v/, '');
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isNewer(latest: string, current: string): boolean {
  const l = parseSemver(latest);
  const c = parseSemver(current);
  if (!l || !c) return false;
  for (let i = 0; i < 3; i++) {
    if (l[i] !== c[i]) return l[i] > c[i];
  }
  return false;
}

interface GhAsset {
  name?: unknown;
  browser_download_url?: unknown;
}

interface GhRelease {
  tag_name?: unknown;
  html_url?: unknown;
  assets?: unknown;
}

export function parseReleasePayload(data: unknown, currentVersion: string): UpdateResult {
  if (!data || typeof data !== 'object') {
    return { kind: 'failed', message: 'Could not read release info.' };
  }
  const rel = data as GhRelease;
  const tag = typeof rel.tag_name === 'string' ? rel.tag_name.trim() : '';
  const releaseUrl = typeof rel.html_url === 'string' ? rel.html_url.trim() : '';
  if (!tag || !releaseUrl.startsWith(ALLOWED_PREFIX)) {
    return { kind: 'failed', message: 'Unexpected release response.' };
  }
  const version = tag.replace(/^v/, '');
  if (!isNewer(version, currentVersion)) {
    return { kind: 'up_to_date' };
  }
  let downloadUrl = releaseUrl;
  if (Array.isArray(rel.assets)) {
    for (const item of rel.assets as GhAsset[]) {
      if (
        typeof item?.name === 'string' &&
        item.name.endsWith('.apk') &&
        typeof item.browser_download_url === 'string' &&
        item.browser_download_url.startsWith(ALLOWED_PREFIX)
      ) {
        downloadUrl = item.browser_download_url;
        break;
      }
    }
  }
  return { kind: 'available', info: { version, downloadUrl, releaseUrl } };
}

export async function checkForUpdate(
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateResult> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetchImpl(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: ctl.signal,
    });
    if (!res.ok) {
      return { kind: 'failed', message: 'Could not reach GitHub.' };
    }
    const data: unknown = await res.json();
    return parseReleasePayload(data, currentVersion);
  } catch {
    return { kind: 'failed', message: 'Could not check for updates. Check your internet connection.' };
  } finally {
    clearTimeout(timer);
  }
}

import { checkForUpdate, isNewer, parseReleasePayload, parseSemver } from '../updates';

describe('semver helpers', () => {
  test('parses clean vX.Y.Z and X.Y.Z versions', () => {
    expect(parseSemver('v1.2.3')).toEqual([1, 2, 3]);
    expect(parseSemver('1.10.0')).toEqual([1, 10, 0]);
    expect(parseSemver('v1.2.3-rc1')).toBeNull();
    expect(parseSemver('bad')).toBeNull();
  });

  test('compares newer versions accurately', () => {
    expect(isNewer('1.1.2', '1.1.1')).toBe(true);
    expect(isNewer('1.2.0', '1.1.9')).toBe(true);
    expect(isNewer('2.0.0', '1.9.9')).toBe(true);
    expect(isNewer('1.1.1', '1.1.1')).toBe(false);
    expect(isNewer('1.0.5', '1.1.1')).toBe(false);
  });
});

describe('parseReleasePayload', () => {
  test('prefers the direct APK asset URL when a newer release exists', () => {
    const res = parseReleasePayload(
      {
        tag_name: 'v1.2.0',
        html_url: 'https://github.com/rodanr/PocketRemote/releases/tag/v1.2.0',
        assets: [
          {
            name: 'PocketRemote-1.2.0.dmg',
            browser_download_url: 'https://github.com/rodanr/PocketRemote/releases/download/v1.2.0/PocketRemote-1.2.0.dmg',
          },
          {
            name: 'PocketRemote-1.2.0.apk',
            browser_download_url: 'https://github.com/rodanr/PocketRemote/releases/download/v1.2.0/PocketRemote-1.2.0.apk',
          },
        ],
      },
      '1.1.1',
    );
    expect(res).toEqual({
      kind: 'available',
      info: {
        version: '1.2.0',
        downloadUrl: 'https://github.com/rodanr/PocketRemote/releases/download/v1.2.0/PocketRemote-1.2.0.apk',
        releaseUrl: 'https://github.com/rodanr/PocketRemote/releases/tag/v1.2.0',
      },
    });
  });

  test('returns up_to_date when versions match', () => {
    const res = parseReleasePayload(
      {
        tag_name: 'v1.1.1',
        html_url: 'https://github.com/rodanr/PocketRemote/releases/tag/v1.1.1',
      },
      '1.1.1',
    );
    expect(res).toEqual({ kind: 'up_to_date' });
  });

  test('rejects release URLs outside the repository', () => {
    const res = parseReleasePayload(
      {
        tag_name: 'v9.9.9',
        html_url: 'https://evil.example/app.apk',
      },
      '1.1.1',
    );
    expect(res.kind).toBe('failed');
  });
});

describe('checkForUpdate', () => {
  test('handles network failures gracefully', async () => {
    const fakeFetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const res = await checkForUpdate('1.1.1', fakeFetch);
    expect(res.kind).toBe('failed');
  });
});

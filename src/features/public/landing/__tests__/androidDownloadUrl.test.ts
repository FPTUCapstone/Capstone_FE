import { afterEach, describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { getAndroidDownloadUrl } from '../androidDownload.server';

const stat = vi.hoisted(() => vi.fn());
vi.mock('node:fs/promises', () => ({ stat }));
vi.mock('server-only', () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  stat.mockReset();
});

describe('resolving the Android demo APK', () => {
  it('prefers the configured HTTPS asset over a bundled file', async () => {
    const apk = 'https://example.org/releases/tripmate.apk';
    vi.stubEnv('TRIPMATE_ANDROID_APK_URL', apk);
    expect(await getAndroidDownloadUrl()).toBe(apk);
    expect(stat).not.toHaveBeenCalled();
  });

  it.each(['', 'http://example.org/tripmate.apk', 'javascript:alert(1)', 'https://user:secret@example.org/a.apk'])(
    'uses the local build for absent or unusable external configuration (%s)',
    async (url) => {
      vi.stubEnv('TRIPMATE_ANDROID_APK_URL', url);
      stat.mockResolvedValue({ isFile: () => true, size: 100 });
      expect(await getAndroidDownloadUrl()).toBe('/downloads/tripmate-demo.apk');
      expect(stat).toHaveBeenCalledWith(join(process.cwd(), 'public', 'downloads', 'tripmate-demo.apk'));
    },
  );

  it('returns no download for a missing or empty build', async () => {
    vi.stubEnv('TRIPMATE_ANDROID_APK_URL', '');
    stat.mockRejectedValueOnce(new Error('ENOENT'));
    expect(await getAndroidDownloadUrl()).toBeNull();
    stat.mockResolvedValue({ isFile: () => true, size: 0 });
    expect(await getAndroidDownloadUrl()).toBeNull();
  });
});

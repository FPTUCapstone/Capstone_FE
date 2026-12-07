import 'server-only';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';

const localApk = '/downloads/tripmate-demo.apk';

export async function getAndroidDownloadUrl(): Promise<string | null> {
  const configured = process.env.TRIPMATE_ANDROID_APK_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {
      // An invalid deployment URL can still fall back to a packaged demo.
    }
  }

  try {
    const file = await stat(join(process.cwd(), 'public', localApk));
    return file.isFile() && file.size > 0 ? localApk : null;
  } catch {
    return null;
  }
}

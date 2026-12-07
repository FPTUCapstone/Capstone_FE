import { safeHttpsUrl } from '@/lib/safeUrl';

/** Published CMS fields can point to a page on this site or an HTTPS resource. */
export function safeLandingUrl(value: string | null | undefined): string | null {
  const target = value?.trim();
  if (!target || target.includes('\\') || /[\t\r\n]/.test(target)) return null;
  if (target.startsWith('//')) return null;
  return target.startsWith('/') ? target : safeHttpsUrl(target);
}

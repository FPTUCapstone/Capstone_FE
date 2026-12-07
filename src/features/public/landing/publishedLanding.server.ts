import {
  isLandingContent,
  type BannerContent,
  type LandingContent,
} from '@/features/admin/landing-content/landingContent';
import { fetchBackend } from '@/lib/server/backend';
import { safeLandingUrl } from './landingUrl';

export function visibleBanner(banner: BannerContent, now = new Date()) {
  const href = safeLandingUrl(banner.link);
  const imageUrl = safeLandingUrl(banner.image?.url);
  if (!href || !imageUrl || !banner.displayStart || !banner.displayEnd) return null;

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  return banner.displayStart <= today && today <= banner.displayEnd ? { href, imageUrl } : null;
}

/** Initial snapshot installed by the backend migration, before a staff publication. */
function isBootstrapContent(version: number, { hero, destinations, featuredTourIds, banner }: LandingContent) {
  return version === 1 && hero.headline === 'Discover Vietnam' && hero.subHeadline === '' &&
    hero.backgroundImage === null && hero.ctaLabel === 'Explore tours' && hero.ctaTarget === '/tours' &&
    destinations.length === 0 && featuredTourIds.length === 0 &&
    banner.image === null && !banner.link && !banner.displayStart && !banner.displayEnd;
}

export async function getPublishedLandingContent() {
  try {
    const response = await fetchBackend('/api/v1/landing-content', { headers: { Accept: 'application/json' } }, 2500);
    if (!response.ok) return undefined;
    const snapshot = await response.json();
    if (!Number.isInteger(snapshot?.versionNumber) || !isLandingContent(snapshot.content)) return undefined;
    const content: LandingContent = snapshot.content;
    if (isBootstrapContent(snapshot.versionNumber, content)) return undefined;
    return { ...content, banner: visibleBanner(content.banner) };
  } catch {
    // The editorial introduction and public catalog also work before the CMS is available.
    return undefined;
  }
}

export type PublishedLandingContent = NonNullable<Awaited<ReturnType<typeof getPublishedLandingContent>>>;

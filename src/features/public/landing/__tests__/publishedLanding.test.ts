import { describe, expect, it, vi } from 'vitest';
import { emptyContent } from '@/features/admin/landing-content/landingContent';
import { fetchBackend } from '@/lib/server/backend';
import { getPublishedLandingContent, visibleBanner } from '../publishedLanding.server';
import { safeLandingUrl } from '../landingUrl';

vi.mock('@/lib/server/backend', () => ({ fetchBackend: vi.fn() }));

const bootstrap = {
  ...emptyContent(),
  hero: { headline: 'Discover Vietnam', subHeadline: '', backgroundImage: null, ctaLabel: 'Explore tours', ctaTarget: '/tours' },
};

describe('public landing content', () => {
  it('uses the local introduction for the original database seed but honors later publications', async () => {
    for (const versionNumber of [1, 2]) {
      vi.mocked(fetchBackend).mockResolvedValue(Response.json({ versionNumber, content: bootstrap }));
      const page = await getPublishedLandingContent();
      expect(page?.hero.headline).toBe(versionNumber === 1 ? undefined : bootstrap.hero.headline);
    }
    expect(fetchBackend).toHaveBeenCalledWith('/api/v1/landing-content', expect.any(Object), expect.any(Number));
  });

  it('honors an edited first publication and keeps the ordered tour IDs', async () => {
    const content = { ...bootstrap, featuredTourIds: ['42', '19'] };
    vi.mocked(fetchBackend).mockResolvedValue(Response.json({ versionNumber: 1, content }));
    expect((await getPublishedLandingContent())?.featuredTourIds).toEqual(['42', '19']);
  });

  it('falls back when the public endpoint is unavailable or malformed', async () => {
    vi.mocked(fetchBackend).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ draft: bootstrap }));
    for (let attempt = 0; attempt < 3; attempt++) expect(await getPublishedLandingContent()).toBeUndefined();
  });

  it('shows a scheduled banner only during its inclusive Vietnam business dates', () => {
    const banner = { image: { mediaId: '1', url: 'https://cdn.example/cover.webp' }, link: '/tours', displayStart: '2026-12-08', displayEnd: '2026-12-08' };
    expect(visibleBanner(banner, new Date('2026-12-07T16:59:59Z'))).toBeNull();
    expect(visibleBanner(banner, new Date('2026-12-07T17:00:00Z'))).toEqual({ href: '/tours', imageUrl: banner.image.url });
    expect(visibleBanner(banner, new Date('2026-12-08T17:00:00Z'))).toBeNull();
    expect(visibleBanner({ ...banner, link: '//elsewhere' }, new Date('2026-12-08T12:00:00Z'))).toBeNull();
  });

  it('accepts a same-site path or HTTPS destination', () => {
    expect(safeLandingUrl('/pois?q=Huế')).toBe('/pois?q=Huế');
    expect(safeLandingUrl('https://example.com/tours')).toBe('https://example.com/tours');
    for (const invalid of ['//example.org', '/\\example.org', 'javascript:void(0)', 'http://example.org']) {
      expect(safeLandingUrl(invalid)).toBeNull();
    }
  });
});

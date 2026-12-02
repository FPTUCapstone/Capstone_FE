import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/features/operator/common/components/PartnerWorkspaceLayout', () => ({
  PartnerWorkspaceLayout: ({ children }: { children: unknown }) => children,
}));
vi.mock('@/features/operator/weather-safety/components/WeatherSafetyReviewDetailPage', () => ({
  WeatherSafetyReviewDetailPage: () => null,
}));

import PartnerWeatherSafetyReviewPage from './page';

/** Audit 2026-12-02 bug #7a: a malformed id used to call the API with `NaN`. */
describe('/partner/weather-safety-reviews/[reviewId]', () => {
  beforeEach(() => {
    mocks.notFound.mockClear();
  });

  it.each(['abc', '0', '-3', '12abc', '1.5'])('shows Not Found for the invalid id %s', async (reviewId) => {
    await expect(PartnerWeatherSafetyReviewPage({ params: Promise.resolve({ reviewId }) }))
      .rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
  });

  it('renders the detail page for a positive id', async () => {
    await expect(PartnerWeatherSafetyReviewPage({ params: Promise.resolve({ reviewId: '42' }) }))
      .resolves.toBeDefined();
    expect(mocks.notFound).not.toHaveBeenCalled();
  });
});

import { expect, it, vi } from 'vitest';
import { fetchBackend } from '@/lib/server/backend';
import { GET } from './route';

vi.mock('@/lib/server/backend', () => ({
  fetchBackend: vi.fn(),
  BackendConfigurationError: class extends Error {},
}));

it.each([400, 404])('returns a retryable error on %i without sampling Explore', async (status) => {
  vi.mocked(fetchBackend).mockReset().mockResolvedValue(new Response(null, { status }));
  const response = await GET();
  expect(fetchBackend).toHaveBeenCalledTimes(1);
  expect(response.status).toBe(503);
  expect(response.headers.get('retry-after')).toBeTruthy();
  expect(response.headers.get('cache-control')).toBe('no-store');
});

it('preserves categories represented by a single POI', async () => {
  const categories = [{ id: 4, name: 'Water park', poiCount: 1 }];
  vi.mocked(fetchBackend).mockReset().mockResolvedValue(Response.json(categories));
  expect(await (await GET()).json()).toEqual(categories);
});

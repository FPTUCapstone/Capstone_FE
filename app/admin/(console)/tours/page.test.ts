import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ redirect: vi.fn() }));

vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));

import AdminToursIndexPage from './page';

describe('/admin/tours index', () => {
  beforeEach(() => {
    mocks.redirect.mockReset();
  });

  it('redirects to the tour moderation queue', () => {
    AdminToursIndexPage();

    expect(mocks.redirect).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).toHaveBeenCalledWith('/admin/tours/reviews');
  });
});

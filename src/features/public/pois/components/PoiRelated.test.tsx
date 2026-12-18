import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PoiRelated } from './PoiRelated';

afterEach(() => vi.unstubAllGlobals());

it('uses public identifiers and drops invalid destinations', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    tours: [{ id: 123, name: 'Walking tour' }], services: [{ id: '../', name: 'Broken' }], hasStay: true,
  })));
  render(<PoiRelated id={345} />);
  expect((await screen.findByText('Walking tour')).getAttribute('href')).toBe('/tours/123');
  expect(screen.queryByText('Broken')).toBeNull();
  expect(screen.getByText('Xem nơi lưu trú').getAttribute('href')).toBe('/stays/345');
});

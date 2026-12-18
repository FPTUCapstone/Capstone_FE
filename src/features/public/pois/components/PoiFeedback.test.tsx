import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PoiFeedback } from './PoiFeedback';

afterEach(() => vi.unstubAllGlobals());

function show(data: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)));
  render(<PoiFeedback id={345} count={2} average={4.5} />);
}

it('separates legacy scores from published comments', async () => {
  show({ counts: [0, 0, 0, 1, 1], recent: [] });
  expect(await screen.findByLabelText('5 sao · 1 lượt')).toBeTruthy();
  expect(screen.getByText(/Chưa có nhận xét công khai/)).toBeTruthy();
});

it('shows published feedback with the rating and anonymous name', async () => {
  show({ counts: [0, 0, 0, 1, 1], recent: [{ author: 'Traveler', rating: 5,
    title: 'Buổi sáng', content: 'Đi bộ dọc bờ biển', createdAtUtc: '2026-10-05T08:00:00Z' }] });
  expect(await screen.findByText('Đi bộ dọc bờ biển')).toBeTruthy();
  expect(screen.getByText('Du khách')).toBeTruthy();
});

it('does not display stale or inconsistent totals', async () => {
  show({ counts: [0, 0, 0, 0, 2], recent: [] });
  expect(await screen.findByRole('button', { name: /Tải lại trang/ })).toBeTruthy();
  expect(screen.queryByLabelText('5 sao · 2 lượt')).toBeNull();
});

it('can retry the review request on a network error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  render(<PoiFeedback id={345} count={2} average={4.5} />);
  expect(await screen.findByRole('button', { name: /Thử lại/ })).toBeTruthy();
});

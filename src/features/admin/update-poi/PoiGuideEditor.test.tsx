import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PoiGuideEditor } from './PoiGuideEditor';

import { guideTemplate } from './guideTemplate';

it.each(["Bãi biển","Ẩm thực","Danh lam & Di sản","Bảo tàng","Lưu trú","Văn hóa","Thiên nhiên","Mua sắm","Giáo dục","Kiến trúc","Lịch sử","Giao thông","Thư giãn","Giải trí","Điểm tham quan thiên nhiên","Công viên chủ đề","Thể thao","Công viên nước","Thuê xe"])('gives editors guidance for %s', category => {
  expect(guideTemplate(category)?.[1].length).toBeGreaterThan(25);
});

afterEach(() => vi.unstubAllGlobals());

it('keeps edits and the guide token when adopting a new master version', async () => {
  const previous = '2026-12-10T00:00:00.1234567Z';
  const current = '2026-12-10T00:00:00.1234568Z';
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({
    expectedUpdatedAtUtc: previous, expectedVersion: 'v2', draft: null, published: null, history: [],
  })).mockResolvedValueOnce(new Response(null, { status: 409 }));
  vi.stubGlobal('fetch', fetcher);
  const props = { id: '345', category: 'Bãi biển', admin: false };
  const { rerender } = render(<PoiGuideEditor {...props} masterVersion={previous} />);
  fireEvent.click(screen.getByText('Hướng dẫn tham quan'));
  fireEvent.click(await screen.findByText('Thêm điểm nổi bật'));
  fireEvent.change(screen.getByLabelText('Nội dung 1'), { target: { value: 'Nội dung mới' } });
  rerender(<PoiGuideEditor {...props} masterVersion={current} />);
  fireEvent.click(screen.getByText('Dùng phiên bản địa điểm mới và giữ bản nhập'));
  fireEvent.click(screen.getByText('Lưu bản nháp'));
  await screen.findByText(/Bản nhập vẫn còn/);
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({
    expectedUpdatedAtUtc: current, expectedVersion: 'v2', payload: { highlights: ['Nội dung mới'] },
  });
});

it('publishes only the saved revision with the current master and draft versions', async () => {
  const guard = { expectedUpdatedAtUtc: '2026-12-10T08:00:00.1234567+07:00', expectedVersion: 'draft1' };
  const draft = { revisionId: 12, payload: { highlights: ['Bờ biển'] }, evidence: [] };
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ ...guard, draft, published: null, history: [] }))
    .mockResolvedValueOnce(Response.json({ ...guard, expectedVersion: 'current', draft: null, published: draft, history: [] }));
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('confirm', () => true);
  render(<PoiGuideEditor id="345" category="Bãi biển" admin />);
  fireEvent.click(screen.getByText('Hướng dẫn tham quan'));
  fireEvent.click(await screen.findByText('Xuất bản'));
  await screen.findByText('Đã cập nhật bản công khai.');
  expect(fetcher.mock.calls[1][0]).toBe('/api/admin/pois/345/guide/12/publish');
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual(guard);
  expect(screen.queryByText('Xuất bản')).toBeNull();
});

it('keeps staff input on conflict and does not expose publication', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({
    expectedUpdatedAtUtc: '2026-12-10T00:00:00Z', expectedVersion: null,
    draft: null, published: null, history: [],
  })).mockResolvedValueOnce(new Response(null, { status: 409 }));
  vi.stubGlobal('fetch', fetcher);
  render(<PoiGuideEditor id="345" category="Bãi biển" admin={false} />);
  fireEvent.click(screen.getByText('Hướng dẫn tham quan'));
  fireEvent.click(await screen.findByText('Thêm điểm nổi bật'));
  const input = screen.getByLabelText('Nội dung 1');
  fireEvent.change(input, { target: { value: 'Bãi biển Non Nước' } });
  fireEvent.click(screen.getByText('Lưu bản nháp'));
  expect(await screen.findByText(/đã thay đổi/)).toBeTruthy();
  expect((input as HTMLInputElement).value).toBe('Bãi biển Non Nước');
  expect(screen.queryByText('Xuất bản')).toBeNull();
});

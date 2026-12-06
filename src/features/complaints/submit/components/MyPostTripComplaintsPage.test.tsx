import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getMyPostTripComplaints: vi.fn() }));
vi.mock('../services/postTripComplaintApi', () => api);

import { MyPostTripComplaintsPage } from './MyPostTripComplaintsPage';

/** Audit 2026-12-02 bug #8: the page was 100% English on a Vietnamese site. */
describe('MyPostTripComplaintsPage', () => {
  it('lists complaints in Vietnamese, with a readable status', async () => {
    api.getMyPostTripComplaints.mockResolvedValue([{
      complaintId: '7', bookingId: '30', bookingCode: 'BK-30', tourTitle: 'Hội An 1 ngày',
      status: 'AwaitingOperatorResponse', reasonCategory: 'ServiceQuality',
      submittedAtUtc: '2026-11-20T03:00:00Z', responseDeadlineUtc: '2026-11-23T03:00:00Z', evidenceCount: 2,
    }]);

    render(<MyPostTripComplaintsPage />);

    expect(await screen.findByRole('heading', { name: 'Khiếu nại sau chuyến đi của tôi' })).toBeDefined();
    expect(screen.getByText('Chờ đơn vị tổ chức tour phản hồi')).toBeDefined();
    expect(screen.getByText(/Chất lượng dịch vụ · 2 tệp bằng chứng/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Xem khiếu nại' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Xem phản hồi của đơn vị tổ chức tour' })).toBeDefined();
    expect(screen.queryByText(/complaint/i)).toBeNull();
  });

  it('explains the empty list in Vietnamese', async () => {
    api.getMyPostTripComplaints.mockResolvedValue([]);

    render(<MyPostTripComplaintsPage />);

    expect(await screen.findByText('Bạn chưa gửi khiếu nại nào sau chuyến đi.')).toBeDefined();
    expect(screen.getByRole('link', { name: /Xem chuyến đi của tôi/ })).toBeDefined();
  });
});

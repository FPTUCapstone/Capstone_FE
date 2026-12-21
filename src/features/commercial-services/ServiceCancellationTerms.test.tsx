import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ServiceCancellationTerms } from './ServiceCancellationTerms';

afterEach(() => cleanup());

describe('ServiceCancellationTerms (TM-253 D2, D3)', () => {
  it('shows the platform table and keeps the provider text as a note, never as the cancellation policy', () => {
    render(<ServiceCancellationTerms rule="Tiered48h24h" providerNote="Miễn phí hủy trước 2 giờ" />);
    expect(screen.getByText('Chính sách hủy của TripMate')).toBeDefined();
    expect(screen.getByText(/Hủy từ 48 giờ trở lên.*hoàn 100%/)).toBeDefined();
    expect(screen.getByText('Lưu ý từ đối tác')).toBeDefined();
    expect(screen.getByText('Miễn phí hủy trước 2 giờ')).toBeDefined();
    expect(screen.getByText(/không thay đổi mức hoàn tiền/)).toBeDefined();
  });

  it('says a pay-at-venue booking is free to cancel and hides an empty note', () => {
    render(<ServiceCancellationTerms rule="FreeBeforeStart" providerNote={null} />);
    expect(screen.getAllByText(/miễn phí/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('Lưu ý từ đối tác')).toBeNull();
  });
});

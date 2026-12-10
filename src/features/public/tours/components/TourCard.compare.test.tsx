import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { TourSearchItemDto } from '../types/tour';
import { TourCard } from './TourCard';

const tour: TourSearchItemDto = {
  tourId: '42',
  title: 'Hội An 2 ngày',
  destinations: ['Hội An'],
  operatorName: 'Endpoint Travel',
  durationDays: 2,
  basePrice: 800000,
  currency: 'VND',
  representativeScheduleId: null,
  departureAtUtc: '2026-12-20T01:00:00Z',
  availabilityStatus: 'Available',
  remainingSlots: 11,
  thumbnailUrl: null,
};

describe('TourCard compare and match', () => {
  it('shows no compare box or match badge unless asked to', () => {
    render(<TourCard tour={tour} />);

    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/Phù hợp/)).toBeNull();
  });

  it('offers a labelled compare box that reports the choice', () => {
    const onToggle = vi.fn();
    render(<TourCard tour={tour} compare={{ selected: false, disabled: false, onToggle }} />);

    const box = screen.getByRole('checkbox', { name: 'So sánh tour Hội An 2 ngày' }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('shows a chosen tour as checked', () => {
    render(<TourCard tour={tour} compare={{ selected: true, disabled: false, onToggle: vi.fn() }} />);

    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  });

  it('disables the box when the limit is reached', () => {
    render(<TourCard tour={tour} compare={{ selected: false, disabled: true, onToggle: vi.fn() }} />);

    expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
  });

  it('shows how well the tour matches the Traveler', () => {
    render(<TourCard tour={tour} matchingScore={86} />);

    expect(screen.getByText('Phù hợp 86%')).toBeTruthy();
  });

  it('drops a trailing .00 from the matching score', () => {
    render(<TourCard tour={tour} matchingScore={86.5} />);

    expect(screen.getByText('Phù hợp 86.5%')).toBeTruthy();
  });
});

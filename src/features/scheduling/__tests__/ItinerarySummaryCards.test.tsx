import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ItinerarySummaryCards } from '../components/ItinerarySummaryCards';
import { ItineraryDetailDto, ItineraryDetailItemDto } from '../types/schedulingTypes';

function item(overrides: Partial<ItineraryDetailItemDto>): ItineraryDetailItemDto {
  return {
    itemId: 1,
    sequenceNo: 1,
    poiId: 1,
    poiName: 'A',
    category: null,
    kind: 'Visit',
    plannedArrival: '2026-10-20T08:00:00+07:00',
    plannedDeparture: '2026-10-20T09:00:00+07:00',
    travelDurationFromPreviousMinutes: null,
    stayDurationMinutes: 60,
    estimatedCost: null,
    isMandatory: false,
    recommendationReason: null,
    isUnavailable: false,
    ...overrides,
  };
}

const itinerary: ItineraryDetailDto = {
  itineraryId: 1,
  schedulingRequestId: 1,
  title: 'T',
  version: 1,
  status: 'Draft',
  validFrom: null,
  validTo: null,
  canManage: true,
  totalEstimatedCost: 180000,
  totalDurationMinutes: 480,
  items: [
    item({ itemId: 1, poiId: 1, estimatedCost: 60000, costKind: 'AdmissionTicket' }),
    item({ itemId: 2, poiId: 2, estimatedCost: 120000, costKind: 'AverageSpend' }),
    item({ itemId: 3, poiId: 3, estimatedCost: null, costKind: 'AdmissionTicket' }),
  ],
};

// ADR-002 (G3): the algorithm card shows where the schedule came from instead of always "optimised".
describe('ItinerarySummaryCards schedule source', () => {
  it('names the schedule source from the backend provenance', () => {
    render(
      <ItinerarySummaryCards
        itinerary={{
          ...itinerary,
          provenance: {
            solverOutcome: 'csp',
            solverKind: 'Csp',
            objectiveMode: 'Lexicographic',
            searchCompleted: false,
            timeOfDayRefined: false,
          },
        }}
      />,
    );

    const card = screen.getByTestId('schedule-source');
    expect(card.textContent).toContain('Lịch tốt nhất CSP tìm được');
    expect(card.textContent).not.toContain('Tối ưu hoàn tất');
  });

  it('claims nothing when the itinerary has no provenance', () => {
    render(<ItinerarySummaryCards itinerary={itinerary} />);

    const card = screen.getByTestId('schedule-source');
    expect(card.textContent).toContain('Chưa ghi nhận');
    expect(card.textContent).not.toContain('Tối ưu');
  });
});

describe('ItinerarySummaryCards cost split (D11-7)', () => {
  it('splits the expected cost into tickets, food and total', () => {
    render(<ItinerarySummaryCards itinerary={itinerary} />);

    const card = screen.getByTestId('cost-split');
    expect(card.textContent).toContain('Vé');
    expect(card.textContent).toContain('60.000 VNĐ');
    expect(card.textContent).toContain('Ăn uống');
    expect(card.textContent).toContain('120.000 VNĐ');
    expect(card.textContent).toContain('Tổng');
    expect(card.textContent).toContain('180.000 VNĐ');
    expect(card.textContent).toContain('1 điểm chưa có thông tin giá');
  });
});

describe('ItinerarySummaryCards budget (D11-7, §3.1 budgetVnd)', () => {
  it('shows the total against the trip budget', () => {
    render(<ItinerarySummaryCards itinerary={{ ...itinerary, budgetVnd: 800000 }} />);

    expect(screen.getByTestId('cost-split').textContent).toContain('180.000 VNĐ / 800.000 VNĐ');
    expect(screen.getByText('Tổng / ngân sách')).toBeDefined();
  });

  it('omits the budget when the trip has none', () => {
    render(<ItinerarySummaryCards itinerary={{ ...itinerary, budgetVnd: null }} />);

    expect(screen.getByTestId('cost-split').textContent).not.toContain('VNĐ / ');
    expect(screen.getByText('Tổng')).toBeDefined();
  });
});

describe('ItinerarySummaryCards on a day of a trip (QA 2026-12-18, BUG-15 and BUG-20)', () => {
  const day = (dayNo: number, totalEstimatedCost: number) => ({
    dayNo, date: `2026-12-2${dayNo}`, itineraryId: dayNo, schedulingRequestId: dayNo, status: 'Draft',
    validFrom: null, validTo: null, lateMinutes: 0, totalEstimatedCost, stopCount: 3,
  });
  const trip = {
    tripId: 7, title: null, startDate: '2026-12-21', dayCount: 2, timeZoneId: 'Asia/Ho_Chi_Minh',
    budgetVnd: 2_000_000, lodging: null, days: [day(1, 100_000), day(2, 0)], unplacedPlaces: [],
  };

  it('compares the whole trip with the trip budget, not the day with its share', () => {
    render(<ItinerarySummaryCards itinerary={{ ...itinerary, tripId: 7, budgetVnd: 1_050_000 }} trip={trip} />);

    expect(screen.getByTestId('cost-split').textContent).not.toContain('1.050.000');
    expect(screen.getByTestId('trip-cost').textContent).toBe('Cả chuyến: 100.000 VNĐ / 2.000.000 VNĐ');
  });

  it('counts places only and names the rests apart', () => {
    const rest = item({ itemId: 4, poiId: null, poiName: null, kind: 'Rest' });
    render(<ItinerarySummaryCards itinerary={{ ...itinerary, items: [...itinerary.items, rest] }} />);

    expect(screen.getByText('3 điểm')).toBeDefined();
    expect(screen.getByText('Thêm 1 chặng nghỉ')).toBeDefined();
  });
});

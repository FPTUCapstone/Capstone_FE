import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItineraryTimeline } from '../components/ItineraryTimeline';
import { ItineraryDetailItemDto } from '../types/schedulingTypes';
import { MOTORBIKE_ESTIMATE_NOTE } from '../utils/itineraryPresentation';

describe('ItineraryTimeline (UC-11)', () => {
  afterEach(() => {
    cleanup();
  });

  const mockItems: ItineraryDetailItemDto[] = [
    {
      itemId: 1,
      sequenceNo: 1,
      poiId: 101,
      poiName: 'Bảo tàng Điêu khắc Chăm',
      category: 'Văn hóa & Di sản',
      kind: 'Visit',
      plannedArrival: '2026-10-20T08:00:00+07:00',
      plannedDeparture: '2026-10-20T09:00:00+07:00',
      stayDurationMinutes: 60,
      travelDurationFromPreviousMinutes: null,
      estimatedCost: 60000,
      isMandatory: true,
      recommendationReason: 'Phù hợp với sở thích Văn hóa & Di sản',
      isUnavailable: false,
    },
    {
      itemId: 2,
      sequenceNo: 2,
      poiId: null,
      poiName: 'Bữa trưa đặc sản Mì Quảng',
      category: 'Ẩm thực',
      kind: 'Rest',
      plannedArrival: '2026-10-20T12:00:00+07:00',
      plannedDeparture: '2026-10-20T13:00:00+07:00',
      stayDurationMinutes: 60,
      travelDurationFromPreviousMinutes: 15,
      estimatedCost: 65000,
      costKind: 'AverageSpend',
      isMandatory: false,
      recommendationReason: 'Nghỉ ngơi và thưởng thức đặc sản',
      isUnavailable: false,
    },
    {
      itemId: 3,
      sequenceNo: 3,
      poiId: 102,
      poiName: 'Cầu Rồng Đà Nẵng',
      category: 'Danh lam thắng cảnh',
      kind: 'Visit',
      plannedArrival: '2026-10-20T14:00:00+07:00',
      plannedDeparture: '2026-10-20T15:00:00+07:00',
      stayDurationMinutes: 60,
      travelDurationFromPreviousMinutes: 20,
      estimatedCost: 0,
      isMandatory: false,
      recommendationReason: 'Biểu tượng nổi tiếng',
      isUnavailable: true,
    },
  ];

  it('keeps an explicitly added restaurant in one yellow dining/rest card with its cost and duration', () => {
    render(<ItineraryTimeline items={[{
      ...mockItems[0], poiName: 'Bún Bò bà Dũng', category: 'Food & Drink', costKind: 'AverageSpend',
      stayDurationMinutes: 45, estimatedCost: 150000,
    }]} />);
    expect(screen.getByText('Ăn uống / Nghỉ ngơi')).toBeDefined();
    expect(screen.queryByText('Điểm tham quan')).toBeNull();
    expect(screen.getAllByRole('heading', { name: 'Bún Bò bà Dũng' })).toHaveLength(1);
    expect(screen.getByText('45 phút')).toBeDefined();
    expect(screen.getByText('Mức chi tiêu dự kiến: 150.000 VNĐ/người')).toBeDefined();
    const card = screen.getByRole('heading', { name: 'Bún Bò bà Dũng' }).closest('[data-item-id]')!.firstElementChild!;
    expect(card.className).toContain('bg-amber-50/40');
  });

  it('renders all stops with sequence numbers and details', () => {
    render(<ItineraryTimeline items={mockItems} />);

    expect(screen.getByText('Bảo tàng Điêu khắc Chăm')).toBeDefined();
    expect(screen.getByText('Bữa trưa đặc sản Mì Quảng')).toBeDefined();
    expect(screen.getByText('Cầu Rồng Đà Nẵng')).toBeDefined();

    // Check item kind badges
    expect(screen.getAllByText('Điểm tham quan').length).toBe(2);
    expect(screen.getByText('Ăn uống / Nghỉ ngơi')).toBeDefined();

    // A place the traveler chose carries no pushy "Bắt buộc" badge; its reason line says it was chosen.
    expect(screen.queryByText('Bắt buộc')).toBeNull();

    // Category chips
    expect(screen.getByText('Văn hóa & Di sản')).toBeDefined();
    expect(screen.getByText('Ẩm thực')).toBeDefined();
    expect(screen.getByText('Danh lam thắng cảnh')).toBeDefined();

    // Unavailable badge
    expect(screen.getByText('Tạm ngưng hoạt động')).toBeDefined();

    // Costs (Review 2, D1)
    expect(screen.getByText('Giá vé dự kiến: 60.000 VNĐ/người')).toBeDefined();
    expect(screen.getByText('Mức chi tiêu dự kiến: 65.000 VNĐ/người')).toBeDefined();
    expect(screen.getByText('Miễn phí')).toBeDefined();
  });

  it('does not claim a free rest with no POI is a sheltered place', () => {
    const shelterRestItem = {
      ...mockItems[1],
      category: 'Natural attraction',
      costKind: undefined,
    };
    render(<ItineraryTimeline items={[mockItems[0], shelterRestItem]} />);
    expect(screen.getByText('Nghỉ tự do — chưa chọn địa điểm')).toBeDefined();
    expect(screen.queryByText('Điểm dừng chân tránh nắng')).toBeNull();
    expect(screen.queryByText('Ăn uống / Nghỉ ngơi')).toBeNull();
  });

  it('names the planned lunch break instead of calling it a free rest', () => {
    const lunchBreak = {
      ...mockItems[1],
      poiId: null,
      poiName: null,
      category: null,
      costKind: undefined,
      recommendationReason: 'Nghỉ ăn trưa',
      friendlyExplanation: null,
    };
    render(<ItineraryTimeline items={[mockItems[0], lunchBreak]} />);
    expect(screen.getByRole('heading', { name: 'Nghỉ ăn trưa' })).toBeDefined();
    expect(screen.getByText('Nghỉ trưa — chưa chọn quán')).toBeDefined();
    // The reason is already the title, so it is not repeated as the explanation.
    expect(screen.getAllByText('Nghỉ ăn trưa').length).toBe(1);
    expect(screen.queryByText('Nghỉ tự do — chưa chọn địa điểm')).toBeNull();
    expect(screen.queryByText('Điểm dừng chân theo lộ trình')).toBeNull();
  });

  it('labels a named non-dining automatic rest without claiming it provides shelter', () => {
    render(<ItineraryTimeline items={[{ ...mockItems[1], poiId: 999, category: 'Rest Area', costKind: undefined }]} />);
    expect(screen.getByText('Nghỉ ngơi')).toBeDefined();
    expect(screen.queryByText('Điểm dừng chân tránh nắng')).toBeNull();
  });

  it('keeps removal and leg-mode editing available for a chosen dining/rest stop', () => {
    const onRemoveStop = vi.fn();
    const onChangeLegMode = vi.fn();
    const dining = { ...mockItems[2], poiName: 'Bún Bò bà Dũng', category: 'Food & Drink', costKind: 'AverageSpend' as const, isUnavailable: false };
    render(<ItineraryTimeline items={[mockItems[0], dining]} editable onRemoveStop={onRemoveStop} onChangeLegMode={onChangeLegMode} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Bún Bò bà Dũng' }));
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Bỏ khỏi lịch' }));
    expect(onRemoveStop).toHaveBeenCalledWith(dining);
    fireEvent.click(screen.getByRole('button', { name: 'Đổi phương tiện đến Bún Bò bà Dũng' }));
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: '🚶 Đi bộ' }));
    expect(onChangeLegMode).toHaveBeenCalledWith(101, 'Walking');
  });



  it('says the price is unknown instead of free when the cost is null (D1)', () => {
    render(<ItineraryTimeline items={[{ ...mockItems[0], estimatedCost: null }]} />);

    expect(screen.getByText('Chưa có thông tin')).toBeDefined();
    expect(screen.queryByText('Miễn phí')).toBeNull();
  });

  it('renders a leg row before item N with travelDurationFromPreviousMinutes', () => {
    render(<ItineraryTimeline items={mockItems} />);

    const legs = screen.getAllByTestId('leg-row');
    expect(legs.length).toBe(2);
    // Itineraries planned before Review 2 have no distance: the km part is hidden.
    expect(legs[0].textContent).toContain('khoảng 15 phút');
    expect(legs[0].textContent).not.toContain('km');
    expect(legs[1].textContent).toContain('khoảng 20 phút');
  });

  describe('Review 2 leg row (D5, D11-6)', () => {
    const legItems: ItineraryDetailItemDto[] = [
      { ...mockItems[0], itemId: 11, poiId: 12, isUnavailable: false },
      {
        ...mockItems[2],
        itemId: 12,
        poiId: 88,
        poiName: 'Ngũ Hành Sơn',
        isUnavailable: false,
        travelDurationFromPreviousMinutes: 22,
        travelDistanceFromPreviousMeters: 9400,
        transportModeFromPrevious: 'Motorbike',
      },
      {
        ...mockItems[2],
        itemId: 13,
        sequenceNo: 3,
        poiId: 35,
        poiName: 'Chùa Quan Thế Âm',
        isUnavailable: false,
        travelDurationFromPreviousMinutes: 4,
        travelDistanceFromPreviousMeters: 600,
        transportModeFromPrevious: 'Motorbike',
      },
      {
        ...mockItems[2],
        itemId: 14,
        sequenceNo: 4,
        poiId: 40,
        poiName: 'Bãi biển Non Nước',
        isUnavailable: false,
        travelDurationFromPreviousMinutes: 70,
        travelDistanceFromPreviousMeters: 31000,
        transportModeFromPrevious: 'Car',
      },
    ];

    it('shows km, minutes and mode per leg', () => {
      render(<ItineraryTimeline items={legItems} />);

      const legs = screen.getAllByTestId('leg-row');
      expect(legs[0].textContent).toContain('9,4 km · khoảng 22 phút · 🛵 Xe máy');
      expect(legs[1].textContent).toContain('600 m · khoảng 4 phút · 🛵 Xe máy');
      expect(legs[2].textContent).toContain('31 km · khoảng 1 giờ 10 phút · 🚗 Ô tô/taxi');
    });

    it('suggests walking only for a short leg that is not walked', () => {
      render(<ItineraryTimeline items={legItems} />);

      expect(screen.getAllByText('Gần, có thể đi bộ ~8 phút')).toHaveLength(1);
    });

    it('shows the motorbike estimate note once at the top', () => {
      render(<ItineraryTimeline items={legItems} />);

      expect(screen.getAllByText('ⓘ Thời gian xe máy là ước tính theo đường ô tô')).toHaveLength(1);
    });

    it('falls back to the trip transport mode when a leg has none', () => {
      render(
        <ItineraryTimeline
          items={[legItems[0], { ...legItems[1], transportModeFromPrevious: null }]}
          tripTransportMode="Car"
        />,
      );

      expect(screen.getByTestId('leg-row').textContent).toContain('🚗 Ô tô/taxi');
      expect(screen.queryByText(/Thời gian xe máy/)).toBeNull();
    });

    it('offers no transport change unless the trip is editable', () => {
      render(<ItineraryTimeline items={legItems} />);

      expect(screen.queryByRole('button', { name: /Đổi phương tiện/ })).toBeNull();
    });

    it('changes the mode of the leg leaving the previous stop', () => {
      const onChangeLegMode = vi.fn();
      render(<ItineraryTimeline items={legItems} editable onChangeLegMode={onChangeLegMode} />);

      fireEvent.click(screen.getByRole('button', { name: 'Đổi phương tiện đến Ngũ Hành Sơn' }));
      const menu = screen.getByRole('menu');
      expect(within(menu).getAllByRole('menuitemradio').map((option) => option.textContent)).toEqual([
        '🚶 Đi bộ',
        '🛵 Xe máy',
        '🚗 Ô tô/taxi',
      ]);
      fireEvent.click(within(menu).getByRole('menuitemradio', { name: '🚶 Đi bộ' }));

      expect(onChangeLegMode).toHaveBeenCalledWith(12, 'Walking');
    });

    it('does not offer transport mode change or walk hint for legs connecting to or from rest stops', () => {
      const onChangeLegMode = vi.fn();
      const itemsWithRest: ItineraryDetailItemDto[] = [
        legItems[0],
        {
          ...legItems[1],
          itemId: 99,
          poiId: 999,
          poiName: 'Động Âm Phủ',
          kind: 'Rest',
          travelDurationFromPreviousMinutes: 2,
          travelDistanceFromPreviousMeters: 750,
          transportModeFromPrevious: 'Motorbike',
        },
        legItems[2],
      ];

      render(<ItineraryTimeline items={itemsWithRest} editable onChangeLegMode={onChangeLegMode} />);

      // The leg into the Rest stop has no [Đổi] button and no walk hint
      expect(screen.queryByRole('button', { name: /Đổi phương tiện đến Động Âm Phủ/i })).toBeNull();
      expect(screen.queryByText(/Gần, có thể đi bộ/i)).toBeNull();
    });

    it('marks stops whose arrival moved after an edit (D11-3)', () => {
      render(<ItineraryTimeline items={legItems} arrivalShifts={new Map([[88, 25], [35, -10]])} />);

      expect(screen.getByText('⟲ lùi 25 phút')).toBeDefined();
      expect(screen.getByText('⟲ sớm hơn 10 phút')).toBeDefined();
    });
  });

  it('formats arrival and departure times under Asia/Ho_Chi_Minh', () => {
    render(<ItineraryTimeline items={mockItems} />);

    expect(screen.getByText('08:00 - 09:00')).toBeDefined();
    expect(screen.getByText('12:00 - 13:00')).toBeDefined();
    expect(screen.getByText('14:00 - 15:00')).toBeDefined();
  });

  it('renders link to POI details (UC-12) when poiId is present and omits when null', () => {
    render(<ItineraryTimeline items={mockItems} />);

    const poiLinks = screen.getAllByRole('link', { name: /Chi tiết địa điểm/i });
    expect(poiLinks.length).toBe(2);
    expect(poiLinks[0].getAttribute('href')).toBe('/pois/101');
    expect(poiLinks[1].getAttribute('href')).toBe('/pois/102');
  });

  it('renders empty placeholder when items array is empty', () => {
    render(<ItineraryTimeline items={[]} />);

    expect(screen.getByText(/Chưa có điểm dừng nào trong lịch trình này/i)).toBeDefined();
  });

  it('shows no day labels for a same-day trip', () => {
    render(<ItineraryTimeline items={mockItems} tripStart="2026-10-20T07:30:00+07:00" />);

    expect(screen.queryByText(/20\/10/)).toBeNull();
  });

  it('labels the next morning when an evening trip waits overnight', () => {
    render(<ItineraryTimeline items={mockItems} tripStart="2026-10-19T20:45:00+07:00" />);

    expect(screen.getByText(/20\/10/)).toBeDefined();
  });

  describe('selecting a leg on the map', () => {
    const stop = (overrides: Partial<ItineraryDetailItemDto>): ItineraryDetailItemDto => ({
      ...mockItems[0],
      isUnavailable: false,
      ...overrides,
    });
    const legItems: ItineraryDetailItemDto[] = [
      stop({ itemId: 11, sequenceNo: 1, poiId: 12, poiName: 'Bảo tàng Chăm' }),
      stop({
        itemId: 12,
        sequenceNo: 2,
        poiId: 88,
        poiName: 'Ngũ Hành Sơn',
        travelDurationFromPreviousMinutes: 10,
        travelDistanceFromPreviousMeters: 8100,
        transportModeFromPrevious: 'Motorbike',
      }),
      stop({
        itemId: 13,
        sequenceNo: 3,
        poiId: 35,
        poiName: 'Chùa Quan Thế Âm',
        travelDurationFromPreviousMinutes: 4,
        travelDistanceFromPreviousMeters: 600,
        transportModeFromPrevious: 'Motorbike',
      }),
    ];

    it('turns the leg pill into a button that names both stops and shows whether it is selected', () => {
      render(
        <ItineraryTimeline
          items={legItems}
          selectableLegIds={new Set(['item-11>item-12', 'item-12>item-13'])}
          selectedLegId="item-11>item-12"
          onSelectLeg={vi.fn()}
        />,
      );

      const first = screen.getByRole('button', { name: /Xem trên bản đồ đoạn từ Bảo tàng Chăm đến Ngũ Hành Sơn/ });
      const second = screen.getByRole('button', { name: /Xem trên bản đồ đoạn từ Ngũ Hành Sơn đến Chùa Quan Thế Âm/ });
      expect(first.getAttribute('aria-pressed')).toBe('true');
      expect(second.getAttribute('aria-pressed')).toBe('false');
      expect(first.textContent).toContain('8,1 km · khoảng 10 phút · 🛵 Xe máy');
      expect(first.className).toContain('focus-visible:ring-2');
    });

    it('reports the leg that was pressed', () => {
      const onSelectLeg = vi.fn();
      render(
        <ItineraryTimeline
          items={legItems}
          selectableLegIds={new Set(['item-11>item-12', 'item-12>item-13'])}
          onSelectLeg={onSelectLeg}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /đến Chùa Quan Thế Âm/ }));

      expect(onSelectLeg).toHaveBeenCalledWith('item-12>item-13');
    });

    it('keeps the change-mode control separate: it does not select the leg', () => {
      const onSelectLeg = vi.fn();
      render(
        <ItineraryTimeline
          items={legItems}
          editable
          onChangeLegMode={vi.fn()}
          selectableLegIds={new Set(['item-11>item-12'])}
          onSelectLeg={onSelectLeg}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Đổi phương tiện đến Ngũ Hành Sơn/ }));

      expect(onSelectLeg).not.toHaveBeenCalled();
    });

    it('leaves a leg the map cannot show as a plain label', () => {
      render(
        <ItineraryTimeline
          items={legItems}
          selectableLegIds={new Set(['item-11>item-12'])}
          onSelectLeg={vi.fn()}
        />,
      );

      expect(screen.getAllByRole('button', { name: /Xem trên bản đồ đoạn/ })).toHaveLength(1);
      expect(screen.getAllByTestId('leg-row')[1].textContent).toContain('600 m');
    });

    it('is a plain label without a selection handler', () => {
      render(<ItineraryTimeline items={legItems} selectableLegIds={new Set(['item-11>item-12'])} />);

      expect(screen.queryByRole('button', { name: /Xem trên bản đồ đoạn/ })).toBeNull();
    });
  });

  describe('Review 2 stop actions and lunch card (D4, D11-1/5)', () => {
    const day: ItineraryDetailItemDto[] = [
      { ...mockItems[0], itemId: 21, poiId: 12, poiName: 'Bảo tàng Chăm', plannedArrival: '2026-10-20T08:00:00+07:00', plannedDeparture: '2026-10-20T09:30:00+07:00' },
      { ...mockItems[0], itemId: 22, sequenceNo: 2, poiId: 88, poiName: 'Ngũ Hành Sơn', isMandatory: false, plannedArrival: '2026-10-20T09:50:00+07:00', plannedDeparture: '2026-10-20T11:40:00+07:00', travelDurationFromPreviousMinutes: 20 },
      { ...mockItems[0], itemId: 23, sequenceNo: 3, poiId: 35, poiName: 'Bãi biển Non Nước', isMandatory: false, plannedArrival: '2026-10-20T12:00:00+07:00', plannedDeparture: '2026-10-20T14:00:00+07:00', travelDurationFromPreviousMinutes: 20 },
    ];
    const handlers = () => ({
      onReplaceStop: vi.fn(),
      onRemoveStop: vi.fn(),
      onViewReviews: vi.fn(),
      onAddFood: vi.fn(),
    });

    it('groups the stop actions in one "⋯" menu', () => {
      const h = handlers();
      render(<ItineraryTimeline items={day} tripStart="2026-10-20T08:00:00+07:00" tripEnd="2026-10-20T17:00:00+07:00" editable {...h} />);

      fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' }));
      const menu = screen.getByRole('menu');
      expect(within(menu).getAllByRole('menuitem').map((entry) => entry.textContent)).toEqual([
        'Thay địa điểm',
        'Bỏ khỏi lịch',
        'Xem đánh giá',
      ]);

      fireEvent.click(within(menu).getByRole('menuitem', { name: 'Thay địa điểm' }));
      expect(h.onReplaceStop).toHaveBeenCalledWith(expect.objectContaining({ itemId: 22 }));

      fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' }));
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Bỏ khỏi lịch' }));
      expect(h.onRemoveStop).toHaveBeenCalledWith(expect.objectContaining({ itemId: 22 }));

      fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' }));
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Xem đánh giá' }));
      expect(h.onViewReviews).toHaveBeenCalledWith(expect.objectContaining({ itemId: 22 }));
    });

    it('offers only reviews to read-only viewers', () => {
      render(<ItineraryTimeline items={day} {...handlers()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' }));
      expect(within(screen.getByRole('menu')).getAllByRole('menuitem').map((entry) => entry.textContent)).toEqual([
        'Xem đánh giá',
      ]);
      expect(screen.queryByText('🍜 Bữa trưa?')).toBeNull();
      expect(screen.queryByRole('button', { name: '＋ Thêm quán ăn' })).toBeNull();
    });

    it('shows the lunch card on the leg closest to noon and one add-food button at the end', () => {
      const h = handlers();
      render(<ItineraryTimeline items={day} tripStart="2026-10-20T08:00:00+07:00" tripEnd="2026-10-20T17:00:00+07:00" editable {...h} />);

      expect(screen.getAllByText('🍜 Bữa trưa?')).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Chọn quán' }));
      expect(h.onAddFood).toHaveBeenCalledWith(expect.objectContaining({ itemId: 22 }));

      fireEvent.click(screen.getByRole('button', { name: '＋ Thêm quán ăn' }));
      expect(h.onAddFood).toHaveBeenLastCalledWith(expect.objectContaining({ itemId: 23 }));
    });

    it('shows no lunch card once the trip has a food stop', () => {
      const withFood = day.map((entry) => (entry.itemId === 23 ? { ...entry, costKind: 'AverageSpend' as const } : entry));
      render(<ItineraryTimeline items={withFood} tripStart="2026-10-20T08:00:00+07:00" tripEnd="2026-10-20T17:00:00+07:00" editable {...handlers()} />);

      expect(screen.queryByText('🍜 Bữa trưa?')).toBeNull();
    });

    describe('with a planned lunch break (UC-10 phase 1a)', () => {
      const lunchBreak: ItineraryDetailItemDto = {
        ...mockItems[1],
        itemId: 40,
        sequenceNo: 3,
        poiId: null,
        poiName: null,
        category: null,
        costKind: undefined,
        estimatedCost: null,
        recommendationReason: 'Nghỉ ăn trưa',
        friendlyExplanation: null,
        plannedArrival: '2026-10-20T11:45:00+07:00',
        plannedDeparture: '2026-10-20T12:30:00+07:00',
        stayDurationMinutes: 45,
        travelDurationFromPreviousMinutes: 5,
      };
      const withLunchBreak = [
        day[0],
        day[1],
        lunchBreak,
        { ...day[2], sequenceNo: 4, plannedArrival: '2026-10-20T12:50:00+07:00', plannedDeparture: '2026-10-20T14:30:00+07:00' },
      ];

      it('offers choosing a restaurant on the lunch break instead of a second lunch card', () => {
        const h = handlers();
        render(<ItineraryTimeline items={withLunchBreak} tripStart="2026-10-20T08:00:00+07:00" tripEnd="2026-10-20T17:00:00+07:00" editable {...h} />);

        expect(screen.queryByText('🍜 Bữa trưa?')).toBeNull();
        const choose = screen.getAllByRole('button', { name: 'Chọn quán' });
        expect(choose).toHaveLength(1);
        fireEvent.click(choose[0]);
        // The restaurant goes where the break is: right after the stop before it.
        expect(h.onAddFood).toHaveBeenCalledWith(expect.objectContaining({ itemId: 22 }));
      });

      it('offers no restaurant choice on the lunch break to read-only viewers', () => {
        render(<ItineraryTimeline items={withLunchBreak} {...handlers()} />);

        expect(screen.queryByRole('button', { name: 'Chọn quán' })).toBeNull();
        expect(screen.getByText('Nghỉ trưa — chưa chọn quán')).toBeDefined();
      });
    });

    describe('with a free rest (no place)', () => {
      const freeRest: ItineraryDetailItemDto = {
        ...mockItems[1],
        itemId: 41,
        sequenceNo: 3,
        poiId: null,
        poiName: null,
        category: null,
        costKind: undefined,
        estimatedCost: null,
        recommendationReason: 'Nghỉ tự do',
        friendlyExplanation: null,
        plannedArrival: '2026-10-20T10:04:00+07:00',
        plannedDeparture: '2026-10-20T10:34:00+07:00',
        stayDurationMinutes: 30,
        travelDurationFromPreviousMinutes: 0,
      };
      // A food stop later in the day hides the separate "Bữa trưa?" card, so only the rest offers a choice.
      const afterRest = { ...day[2], sequenceNo: 4, costKind: 'AverageSpend' as const };
      const withFreeRest = [day[0], day[1], freeRest, afterRest];

      it('offers choosing a food or drink place that takes the free rest\'s place', () => {
        const h = handlers();
        render(<ItineraryTimeline items={withFreeRest} editable {...h} />);

        fireEvent.click(screen.getByRole('button', { name: 'Chọn quán' }));
        // The place goes where the rest is: right after the stop before it, so the rest is dropped.
        expect(h.onAddFood).toHaveBeenCalledWith(expect.objectContaining({ itemId: 22 }));
      });

      it('offers no place choice on the free rest to read-only viewers', () => {
        render(<ItineraryTimeline items={withFreeRest} {...handlers()} />);

        expect(screen.queryByRole('button', { name: 'Chọn quán' })).toBeNull();
        expect(screen.getByText('Nghỉ tự do — chưa chọn địa điểm')).toBeDefined();
      });

      it('offers no place choice on a rest that already has a place', () => {
        const namedRest = { ...freeRest, poiId: 999, poiName: 'Cafe', category: 'Rest Area' };
        render(<ItineraryTimeline items={[day[0], day[1], namedRest, afterRest]} editable {...handlers()} />);

        expect(screen.queryByRole('button', { name: 'Chọn quán' })).toBeNull();
      });
    });

    it('offers no "⋯" menu for a stop without a place', () => {
      const rest: ItineraryDetailItemDto = { ...mockItems[1], itemId: 30, sequenceNo: 4, poiId: null, poiName: null };
      render(<ItineraryTimeline items={[...day, rest]} editable {...handlers()} />);

      expect(screen.queryByRole('button', { name: 'Thao tác với điểm dừng 4' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' })).toBeDefined();
    });
  });

  describe('map highlight (review finding 9)', () => {
    it('reports the stop under keyboard focus as well as under the mouse', () => {
      const onHighlightItem = vi.fn();
      render(<ItineraryTimeline items={mockItems} onHighlightItem={onHighlightItem} />);
      const link = screen.getAllByRole('link', { name: /Chi tiết địa điểm/i })[0];

      fireEvent.focus(link);
      expect(onHighlightItem).toHaveBeenLastCalledWith(1);
      fireEvent.blur(link);
      expect(onHighlightItem).toHaveBeenLastCalledWith(null);

      fireEvent.mouseEnter(link.closest('[data-item-id]')!);
      expect(onHighlightItem).toHaveBeenLastCalledWith(1);
    });
  });
});

describe('ItineraryTimeline stop explanation (UC-10)', () => {
  afterEach(() => {
    cleanup();
  });

  const REASON = 'Phù hợp với sở thích Văn hóa & Di sản';
  const stop: ItineraryDetailItemDto = {
    itemId: 1,
    sequenceNo: 1,
    poiId: 101,
    poiName: 'Bảo tàng Chăm',
    category: 'Văn hóa',
    kind: 'Visit',
    plannedArrival: '2026-10-20T08:00:00+07:00',
    plannedDeparture: '2026-10-20T09:00:00+07:00',
    stayDurationMinutes: 60,
    travelDurationFromPreviousMinutes: null,
    estimatedCost: 60000,
    isMandatory: true,
    recommendationReason: REASON,
    isUnavailable: false,
  };

  it('shows the AI sentence and not the recommendation reason', () => {
    render(<ItineraryTimeline items={[{ ...stop, friendlyExplanation: 'Câu của AI cho điểm này' }]} />);

    expect(screen.getByText('Câu của AI cho điểm này')).toBeTruthy();
    expect(screen.queryByText(REASON)).toBeNull();
  });

  it('falls back to the recommendation reason when the AI sentence is only whitespace', () => {
    render(<ItineraryTimeline items={[{ ...stop, friendlyExplanation: '   ' }]} />);

    expect(screen.getByText(REASON)).toBeTruthy();
  });

  it('shows the recommendation reason when there is no AI sentence', () => {
    render(<ItineraryTimeline items={[stop]} />);

    expect(screen.getByText(REASON)).toBeTruthy();
  });
});

describe('ItineraryTimeline boundary anchors and legs (ADR-0007)', () => {
  afterEach(() => {
    cleanup();
  });

  const stops: ItineraryDetailItemDto[] = [
    {
      itemId: 11,
      sequenceNo: 1,
      poiId: 101,
      poiName: 'Công Viên Mỹ Khê',
      category: 'Park',
      kind: 'Visit',
      plannedArrival: '2026-10-20T08:21:00+07:00',
      plannedDeparture: '2026-10-20T09:21:00+07:00',
      stayDurationMinutes: 60,
      travelDurationFromPreviousMinutes: null,
      estimatedCost: 0,
      isMandatory: false,
      recommendationReason: 'Gần biển',
      isUnavailable: false,
      latitude: 16.06,
      longitude: 108.24,
    },
    {
      itemId: 12,
      sequenceNo: 2,
      poiId: 102,
      poiName: 'Cầu Rồng Đà Nẵng',
      category: 'Landmark',
      kind: 'Visit',
      plannedArrival: '2026-10-20T14:00:00+07:00',
      plannedDeparture: '2026-10-20T15:09:00+07:00',
      stayDurationMinutes: 69,
      travelDurationFromPreviousMinutes: 10,
      travelDistanceFromPreviousMeters: 3000,
      transportModeFromPrevious: 'Car',
      estimatedCost: 0,
      isMandatory: false,
      recommendationReason: 'Biểu tượng',
      isUnavailable: false,
      latitude: 16.061,
      longitude: 108.227,
    },
  ];

  const startLoc = { latitude: 16.068, longitude: 108.214, address: null, name: 'Chợ Cồn' };
  const endSameLoc = { latitude: 16.068, longitude: 108.214, address: null, name: 'Chợ Cồn' };
  const endDistinctLoc = { latitude: 16.07, longitude: 108.25, address: 'Phước Mỹ', name: 'Bãi biển Mỹ Khê' };

  it('renders Start anchor, Approach/Return read-only pills, End anchor, and a single buffer note below End', () => {
    const onSelectLeg = vi.fn();
    render(
      <ItineraryTimeline
        items={stops}
        tripStart="2026-10-20T08:00:00+07:00"
        tripEnd="2026-10-20T15:36:00+07:00"
        tripTransportMode="Motorbike"
        startLocation={startLoc}
        endLocation={endSameLoc}
        initialLeg={{ durationMinutes: 11, distanceMeters: 4500, transportMode: 'Motorbike' }}
        returnLeg={{ durationMinutes: 12, distanceMeters: 800, transportMode: 'Motorbike' }}
        editable
        onChangeLegMode={vi.fn()}
        selectableLegIds={new Set(['start>item-11', 'item-11>item-12', 'item-12>start'])}
        onSelectLeg={onSelectLeg}
      />,
    );

    // Stop count excludes boundary anchors
    expect(screen.getByText('Lộ trình tham quan chi tiết (2 điểm dừng)')).toBeDefined();

    // Start anchor & End anchor
    expect(screen.getByText('Chợ Cồn')).toBeDefined();
    expect(screen.getByText('08:00')).toBeDefined();
    expect(screen.getByText('Quay về Chợ Cồn')).toBeDefined();
    expect(screen.getByText('15:36')).toBeDefined();

    // Pills: Approach (4,5 km · 11m) + inter-stop (3 km · 10m) + Return (800 m · 12m)
    const legRows = screen.getAllByTestId('leg-row');
    expect(legRows).toHaveLength(3);
    expect(legRows[0].textContent).toContain('4,5 km · khoảng 11 phút · 🛵 Xe máy');
    expect(legRows[2].textContent).toContain('800 m · khoảng 12 phút · 🛵 Xe máy');

    // Read-only boundary legs: NO [Đổi] button and NO walk hint even when <1000m
    expect(within(legRows[0]).queryByRole('button', { name: /Đổi phương tiện/i })).toBeNull();
    expect(within(legRows[2]).queryByRole('button', { name: /Đổi phương tiện/i })).toBeNull();
    expect(legRows[2].textContent).not.toContain('có thể đi bộ');

    // Single buffer note below End anchor (rendered ONCE)
    expect(screen.getAllByText('đã tính thêm thời gian dự phòng')).toHaveLength(1);

    // Motorbike note shows because boundary leg uses Motorbike (inter-stop leg is Car)
    expect(screen.getByText(MOTORBIKE_ESTIMATE_NOTE)).toBeDefined();

    // Clicking boundary pills calls onSelectLeg with exact mapGeometry leg IDs
    fireEvent.click(within(legRows[0]).getByRole('button'));
    expect(onSelectLeg).toHaveBeenLastCalledWith('start>item-11');
    fireEvent.click(within(legRows[2]).getByRole('button'));
    expect(onSelectLeg).toHaveBeenLastCalledWith('item-12>start');
  });

  it('renders distinct end anchor with K badge, and falls back when startLocation.name is null', () => {
    const onSelectLeg = vi.fn();
    render(
      <ItineraryTimeline
        items={stops}
        tripStart="2026-10-20T08:00:00+07:00"
        tripEnd="2026-10-20T15:36:00+07:00"
        startLocation={{ latitude: 16.068, longitude: 108.214, address: null, name: null }}
        endLocation={endDistinctLoc}
        initialLeg={{ durationMinutes: 11, distanceMeters: 4500, transportMode: 'Car' }}
        returnLeg={{ durationMinutes: 9, distanceMeters: 2100, transportMode: 'Car' }}
        selectableLegIds={new Set(['start>item-11', 'item-12>end'])}
        onSelectLeg={onSelectLeg}
      />,
    );

    expect(screen.getByText('Điểm xuất phát')).toBeDefined();
    expect(screen.getByText('Bãi biển Mỹ Khê')).toBeDefined();
    expect(screen.getByText('K')).toBeDefined();

    const legRows = screen.getAllByTestId('leg-row');
    fireEvent.click(within(legRows[legRows.length - 1]).getByRole('button'));
    expect(onSelectLeg).toHaveBeenLastCalledWith('item-12>end');
  });

  it('hides boundary leg pill when durationMinutes === 0 while keeping Start/End anchors visible', () => {
    render(
      <ItineraryTimeline
        items={stops}
        tripStart="2026-10-20T08:00:00+07:00"
        tripEnd="2026-10-20T15:36:00+07:00"
        startLocation={startLoc}
        endLocation={endSameLoc}
        initialLeg={{ durationMinutes: 0, distanceMeters: 0, transportMode: 'Motorbike' }}
        returnLeg={{ durationMinutes: 0, distanceMeters: 0, transportMode: 'Motorbike' }}
      />,
    );

    expect(screen.getByText('Chợ Cồn')).toBeDefined();
    expect(screen.getByText('Quay về Chợ Cồn')).toBeDefined();
    // Only the inter-stop leg between item 11 and item 12 is rendered
    expect(screen.getAllByTestId('leg-row')).toHaveLength(1);
    expect(screen.getAllByText('đã tính thêm thời gian dự phòng')).toHaveLength(1);
  });

  it('shows generic copy when the start has no name and the trip returns to it', () => {
    const unnamed = { latitude: 16.068, longitude: 108.214, address: null, name: null };
    render(
      <ItineraryTimeline
        items={stops}
        tripStart="2026-10-20T08:00:00+07:00"
        tripEnd="2026-10-20T15:36:00+07:00"
        startLocation={unnamed}
        endLocation={{ ...unnamed }}
        initialLeg={{ durationMinutes: 11, distanceMeters: 4500, transportMode: 'Car' }}
        returnLeg={{ durationMinutes: 12, distanceMeters: 800, transportMode: 'Car' }}
      />,
    );

    expect(screen.getByText('Điểm xuất phát')).toBeDefined();
    expect(screen.getByText('Quay về điểm xuất phát')).toBeDefined();
  });

  it('shows the single buffer note under the approach leg when there is no return leg', () => {
    render(
      <ItineraryTimeline
        items={stops}
        tripStart="2026-10-20T08:00:00+07:00"
        tripEnd="2026-10-20T15:36:00+07:00"
        startLocation={startLoc}
        endLocation={endSameLoc}
        initialLeg={{ durationMinutes: 11, distanceMeters: 4500, transportMode: 'Car' }}
        returnLeg={null}
      />,
    );

    expect(screen.getByText('Chợ Cồn')).toBeDefined();
    expect(screen.queryByText('Quay về Chợ Cồn')).toBeNull();
    expect(screen.getAllByText('đã tính thêm thời gian dự phòng')).toHaveLength(1);
  });

  it('hides boundary anchors and pills completely when initialLeg and returnLeg are null (legacy/manual)', () => {
    render(
      <ItineraryTimeline
        items={stops}
        tripStart="2026-10-20T08:00:00+07:00"
        tripEnd="2026-10-20T15:36:00+07:00"
        startLocation={startLoc}
        endLocation={endSameLoc}
        initialLeg={null}
        returnLeg={null}
      />,
    );

    expect(screen.queryByText('Chợ Cồn')).toBeNull();
    expect(screen.queryByText('Quay về Chợ Cồn')).toBeNull();
    expect(screen.queryByText('đã tính thêm thời gian dự phòng')).toBeNull();
    expect(screen.getAllByTestId('leg-row')).toHaveLength(1);
  });

  it('renders compact POI thumbnail only when thumbnailUrl is present and hides cleanly on load error', () => {
    const itemsWithPhoto: ItineraryDetailItemDto[] = [
      {
        ...stops[0],
        category: 'Museum',
        thumbnailUrl: 'https://cdn.example.com/cham-museum.jpg',
      },
      {
        ...stops[1],
        thumbnailUrl: null,
      },
    ];

    render(<ItineraryTimeline items={itemsWithPhoto} />);

    // English category is localized to Vietnamese.
    expect(screen.getByText('Bảo tàng')).toBeDefined();

    // Only the stop with thumbnailUrl renders an <img>.
    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute('src')).toBe('https://cdn.example.com/cham-museum.jpg');

    // Broken image auto-hides with no placeholder box left behind.
    fireEvent.error(imgs[0]);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import { realTourDetailViewModel } from '../__fixtures__/tourDetailWire';
import {
  buildTourRouteMapModel,
  formatTourDurationMinutes,
  summarizeTourCancellation,
  tourStopMarkerId,
} from './tourRouteMap';

describe('tourRouteMap utilities', () => {
  it('builds markers and route legs from mapped stop coordinates and meeting point', () => {
    const tour = realTourDetailViewModel((wire) => {
      const schedules = wire.schedules as Array<Record<string, unknown>>;
      schedules[0].meetingLatitude = 16.0544;
      schedules[0].meetingLongitude = 108.2022;
    });

    const model = buildTourRouteMapModel(tour.itinerary, tour.schedules[0], null);
    expect(model.markers).toHaveLength(3);
    expect(model.markers[0]).toMatchObject({
      key: 'start',
      kind: 'start',
      label: 'B',
      position: [108.2022, 16.0544],
    });
    expect(model.markers[1]).toMatchObject({
      label: '1',
      itemId: tourStopMarkerId(1, 1),
      position: [108.33, 15.88],
    });
    expect(model.markers[2]).toMatchObject({
      label: '2',
      itemId: tourStopMarkerId(1, 2),
      position: [108.32, 15.87],
    });
    expect(model.legs).toHaveLength(2);
    expect(model.route.coordinates).toHaveLength(3);
  });

  it('filters markers when a specific day is selected and excludes meeting point after day 1', () => {
    const tour = realTourDetailViewModel((wire) => {
      const itinerary = wire.itinerary as Array<Record<string, unknown>>;
      itinerary.push({
        dayNo: 2,
        items: [
          {
            sequenceNo: 1,
            poi: { poiId: '202', name: 'Bà Nà Hills', address: 'Hòa Vang', latitude: 15.9977, longitude: 107.988 },
            plannedTime: '08:00',
            stayDurationMinutes: 180,
            notes: 'Đi bộ | Tham quan Cầu Vàng',
          },
        ],
      });
      const schedules = wire.schedules as Array<Record<string, unknown>>;
      schedules[0].meetingLatitude = 16.0544;
      schedules[0].meetingLongitude = 108.2022;
    });

    const day2Model = buildTourRouteMapModel(tour.itinerary, tour.schedules[0], 2);
    expect(day2Model.markers).toHaveLength(1);
    expect(day2Model.markers[0].title).toContain('Bà Nà Hills');
  });

  it('summarizes cancellation policies truthfully without hardcoding flexible labels', () => {
    expect(
      summarizeTourCancellation([
        { daysBeforeDeparture: 30, cancellationFeePercent: 0 },
        { daysBeforeDeparture: 7, cancellationFeePercent: 50 },
      ]),
    ).toBe('Miễn phí trước 30 ngày');
    expect(
      summarizeTourCancellation([
        { daysBeforeDeparture: 14, cancellationFeePercent: 25 },
        { daysBeforeDeparture: 0, cancellationFeePercent: 100 },
      ]),
    ).toBe('Theo biểu phí hoàn hủy');
    expect(summarizeTourCancellation([])).toBe('Chưa công bố');
  });

  it('formats tour visit duration minutes cleanly', () => {
    expect(formatTourDurationMinutes(120)).toBe('2 giờ');
    expect(formatTourDurationMinutes(150)).toBe('2 giờ 30 phút');
    expect(formatTourDurationMinutes(45)).toBe('45 phút');
    expect(formatTourDurationMinutes(0)).toBe('');
  });
});

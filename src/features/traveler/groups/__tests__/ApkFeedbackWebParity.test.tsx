import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compareMessengerThreads, groupThread, chatGroupThread } from '../components/useMessenger';
import { TravelServiceCoverImage } from '@/features/commercial-services/TravelServiceCoverImage';
import { InfeasibleScheduleDialog } from '@/features/scheduling/components/InfeasibleScheduleDialog';
import { dropMandatoryIds } from '@/features/scheduling/utils/planningPoiSelection';

afterEach(cleanup);

describe('Web parity for APK feedback fixes', () => {
  it('sorts newly created empty groups ahead of older conversations using createdAtUtc', () => {
    const olderWithMessage = groupThread({
      groupId: 1,
      groupName: 'Nhóm cũ',
      itineraryId: 10,
      itineraryTitle: 'Trip 10',
      itinerarySourceType: 'Manual',
      hostUserId: 1,
      memberCount: 2,
      status: 'Active',
      lastMessage: 'Hello',
      lastMessageAtUtc: '2026-12-13T10:00:00Z',
      createdAtUtc: '2026-12-10T08:00:00Z',
      unreadCount: 0,
    });
    const newlyCreatedEmpty = chatGroupThread({
      groupId: 99,
      groupName: 'Nhóm mới',
      hostUserId: 1,
      memberCount: 3,
      lastMessage: null,
      lastMessageAtUtc: null,
      createdAtUtc: '2026-12-13T12:00:00Z',
      avatarUrl: '/api/v1/chat-groups/99/avatar/00000000-0000-0000-0000-000000000001',
      unreadCount: 0,
    });

    const sorted = [olderWithMessage, newlyCreatedEmpty].sort(compareMessengerThreads);
    expect(sorted.map((t) => t.key)).toEqual(['chat-group:99', 'group:1']);
    expect(sorted[0].avatarUrl).toBe('/api/v1/chat-groups/99/avatar/00000000-0000-0000-0000-000000000001');
  });

  it('falls back to icon placeholder when TravelServiceCoverImage fails to load', () => {
    const { container } = render(
      <TravelServiceCoverImage
        imageUrl="https://cdn.example.com/broken-bike.jpg"
        alt="Honda Wave"
        fallbackIcon="two_wheeler"
        fallbackLabel="Hoàng Gia Rent Bike"
      />,
    );

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img!);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Hoàng Gia Rent Bike')).toBeDefined();
  });

  it('drops blocked POI via InfeasibleScheduleDialog and preserves area anchor in dropMandatoryIds', () => {
    const poiA = {
      id: 10,
      name: 'Bảo tàng Chăm',
      categoryName: 'Bảo tàng',
      address: '2 Đường 2/9, Hải Châu',
      latitude: 16.06,
      longitude: 108.22,
      averageVisitDurationMinutes: 60,
      openingHoursKnown: true,
      hasShelter: true,
    };
    const poiB = {
      id: 20,
      name: 'Cầu Rồng',
      categoryName: 'Tham quan',
      address: 'Đà Nẵng',
      latitude: 16.061,
      longitude: 108.227,
      averageVisitDurationMinutes: 45,
      openingHoursKnown: true,
      hasShelter: false,
    };

    const next = dropMandatoryIds(
      {
        explorationPoi: { label: poiA.name, latitude: poiA.latitude, longitude: poiA.longitude, poi: poiA },
        mandatoryPois: [poiA, poiB],
        searchOriginIds: [10],
      },
      new Set([10]),
    );
    expect(next.mandatoryPois.map((p) => p.id)).toEqual([20]);
    expect(next.explorationPoi?.poi?.id).toBe(20);

    const onDropPois = vi.fn();
    render(
      <InfeasibleScheduleDialog
        message="Địa điểm đóng cửa."
        feasibility={{
          feasible: false,
          requiredMinutes: null,
          blockedPlaces: [{ poiId: 10, poiName: 'Bảo tàng Chăm', reason: 'ClosedAtArrival', closesAt: '17:00' }],
          options: [
            {
              kind: 'DropPlaces',
              startAtUtc: '2026-12-14T09:00:00Z',
              availableMinutes: 240,
              mandatoryPoiIds: [20],
              allowShorterVisits: false,
              budgetVnd: null,
              endAtUtc: '2026-12-14T13:00:00Z',
              droppedPoiIds: [10],
            },
          ],
        }}
        selectedMandatoryPois={[poiA, poiB]}
        tomorrowWindowLabel="08:00 – 12:00"
        isNextDayOfSelected={false}
        onDropPois={onDropPois}
        onScheduleTomorrow={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('infeasible-drop-pois-button'));
    expect(onDropPois).toHaveBeenCalledWith(new Set([10]));
  });
});

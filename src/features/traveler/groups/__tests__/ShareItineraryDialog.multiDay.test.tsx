import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShareItineraryDialog } from '../components/ShareItineraryDialog';
import * as travelGroupApi from '../services/travelGroupApi';
import { listShareableItineraries } from '../services/itinerarySharesApi';
import type { Thread } from '../components/useMessenger';

const thread: Thread = {
  key: 'direct:5',
  kind: 'direct',
  id: 5,
  title: 'Minh Anh',
  unreadCount: 0,
  lastMessage: null,
  lastMessageAtUtc: null,
  createdAtUtc: '2026-12-14T00:00:00Z',
  avatarUrl: null,
};

describe('ShareItineraryDialog & itinerarySharesApi — UC-10 multi-day day labels', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('validates optional tripId/dayNo/dayCount in listShareableItineraries and rejects invalid values', async () => {
    vi.spyOn(travelGroupApi, 'chatRequest').mockResolvedValueOnce({
      items: [
        {
          itineraryId: 101,
          title: 'Đà Nẵng 3 ngày',
          version: 1,
          canManage: true,
          stopCount: 4,
          tripId: 7,
          dayNo: 2,
          dayCount: 3,
        },
        {
          itineraryId: 102,
          title: 'Lịch đơn',
          version: 1,
          canManage: true,
          stopCount: 3,
          tripId: null,
          dayNo: null,
          dayCount: null,
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 2,
    });

    const page = await listShareableItineraries(1);
    expect(page.items).toHaveLength(2);
    expect(page.items[0].dayNo).toBe(2);
    expect(page.items[0].dayCount).toBe(3);

    vi.spyOn(travelGroupApi, 'chatRequest').mockResolvedValueOnce({
      items: [
        {
          itineraryId: 103,
          title: 'Bad',
          version: 1,
          canManage: true,
          stopCount: 1,
          tripId: 0,
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    await expect(listShareableItineraries(1)).rejects.toMatchObject({ status: 502 });
  });

  it('displays "(Ngày k/N)" on multi-day trip days and still lets the traveler share that day', async () => {
    const requestSpy = vi
      .spyOn(travelGroupApi, 'chatRequest')
      .mockResolvedValueOnce({
        items: [
          {
            itineraryId: 201,
            title: 'Đà Nẵng 4 ngày',
            version: 2,
            canManage: true,
            stopCount: 5,
            tripId: 9,
            dayNo: 2,
            dayCount: 4,
          },
          {
            itineraryId: 202,
            title: 'Hội An 1 ngày',
            version: 1,
            canManage: true,
            stopCount: 3,
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 2,
      })
      .mockResolvedValueOnce({
        shareId: '11111111-1111-4111-8111-111111111111',
        messageId: 999,
      });

    const onShared = vi.fn();
    const onClose = vi.fn();
    render(
      <ShareItineraryDialog
        thread={thread}
        onClose={onClose}
        onShared={onShared}
        requestIdFor={() => '22222222-2222-4222-8222-222222222222'}
        onConfirmed={vi.fn()}
      />,
    );

    const tripDayLabel = await screen.findByText('Đà Nẵng 4 ngày (Ngày 2/4)');
    expect(tripDayLabel).toBeDefined();
    expect(screen.getByText('Hội An 1 ngày')).toBeDefined();

    fireEvent.click(tripDayLabel);
    fireEvent.click(screen.getByRole('button', { name: 'Gửi bản sao vào cuộc trò chuyện' }));

    await waitFor(() => expect(onShared).toHaveBeenCalledTimes(1));
    expect(requestSpy.mock.calls[1][2]).toMatchObject({ itineraryId: 201 });
  });
});

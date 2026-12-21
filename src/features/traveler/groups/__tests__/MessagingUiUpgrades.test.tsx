import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  groups: vi.fn(),
  history: vi.fn(),
  direct: vi.fn(),
  directHistory: vi.fn(),
  chatRequest: vi.fn(),
  fetchFriendships: vi.fn(),
  changeFriendship: vi.fn(),
  fetchLocationShare: vi.fn(),
  shareConversationLocation: vi.fn(),
}));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({
    status: 'authenticated',
    context: { userId: 42, fullName: 'Linh Nguyễn', role: 'Traveler' },
  }),
}));
vi.mock('../services/chatNotifications', () => ({
  subscribeToChatChanges: (_: number, notify: (change?: string) => void) => { mocks.notify.mockImplementation(notify); return () => undefined; },
}));
vi.mock('../services/travelGroupApi', async (original) => {
  const mod = await original<typeof import('../services/travelGroupApi')>();
  return {
    ...mod,
    fetchGroupConversations: mocks.groups,
    fetchGroupMessages: mocks.history,
    fetchChatMembers: vi.fn(async () => [
      { memberId: 42, displayName: 'Linh Nguyễn', isHost: true },
      { memberId: 99, displayName: 'An Trần', isHost: false },
    ]),
    chatRequest: mocks.chatRequest,
  };
});
vi.mock('../services/directChatApi', async (original) => {
  const mod = await original<typeof import('../services/directChatApi')>();
  return {
    ...mod,
    fetchDirectConversations: mocks.direct,
    fetchDirectMessages: mocks.directHistory,
    markDirectRead: vi.fn(async () => undefined),
  };
});
vi.mock('../services/chatGroupApi', async (original) => {
  const mod = await original<typeof import('../services/chatGroupApi')>();
  return {
    ...mod,
    fetchChatGroupConversations: vi.fn(async () => ({ items: [], nextBeforeGroupId: null })),
  };
});
vi.mock('../services/friendshipsApi', async (original) => {
  const mod = await original<typeof import('../services/friendshipsApi')>();
  return {
    ...mod,
    fetchFriendships: mocks.fetchFriendships,
    changeFriendship: mocks.changeFriendship,
  };
});
vi.mock('../services/locationSharesApi', async (original) => {
  const mod = await original<typeof import('../services/locationSharesApi')>();
  return {
    ...mod,
    fetchLocationShare: mocks.fetchLocationShare,
    shareConversationLocation: mocks.shareConversationLocation,
    fetchConversationLocations: vi.fn(async () => []),
    buildStaticMapPreviewUrl: () => null,
  };
});

import { GroupChatHub } from '../components/GroupChatHub';

const directThread = {
  conversationId: 12,
  otherUserId: 99,
  displayName: 'An Trần',
  avatarUrl: null,
  lastMessage: 'Hẹn ở cầu Rồng nha',
  lastMessageAtUtc: '2026-12-11T09:05:00Z',
  unreadCount: 1,
};

const directMessages = [
  {
    messageId: 101,
    conversationId: 12,
    senderUserId: 99,
    senderName: 'An Trần',
    content: 'Bạn tới cầu Rồng chưa?',
    createdAtUtc: '2026-12-11T09:00:00Z',
    isReadByOther: false,
  },
  {
    messageId: 102,
    conversationId: 12,
    senderUserId: 99,
    senderName: 'An Trần',
    content: 'Mình đang đứng gần quán cà phê nè',
    createdAtUtc: '2026-12-11T09:02:00Z',
    isReadByOther: false,
  },
  {
    messageId: 103,
    conversationId: 12,
    senderUserId: 42,
    senderName: 'Linh Nguyễn',
    content: 'Đang chạy qua liền nha',
    createdAtUtc: '2026-12-11T09:03:00Z',
    isReadByOther: true,
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.groups.mockResolvedValue({ items: [], nextBeforeGroupId: null });
  mocks.direct.mockResolvedValue({ items: [directThread], nextBeforeConversationId: null });
  mocks.history.mockResolvedValue([]);
  mocks.directHistory.mockResolvedValue(directMessages);
  mocks.fetchFriendships.mockResolvedValue([]);
  mocks.changeFriendship.mockResolvedValue(undefined);
  mocks.fetchLocationShare.mockResolvedValue({
    shareId: 'cfea932a-c89f-4811-9a1b-1234567890ab',
    conversationKind: 'direct_conversation',
    conversationId: 12,
    senderUserId: 99,
    senderName: 'An Trần',
    latitude: 16.0612,
    longitude: 108.2275,
    sharedAtUtc: '2026-12-11T09:04:00Z',
    isActive: true,
  });
  mocks.shareConversationLocation.mockResolvedValue({
    shareId: 'cfea932a-c89f-4811-9a1b-1234567890ab',
    messageId: 104,
  });
  const actionDetails = {
    senderName: 'An Trần',
    content: 'Tin nhắn',
    recalled: false,
    edited: false,
    pinned: false,
    reactions: { counts: {}, mine: null },
  };
  mocks.chatRequest.mockImplementation(async (url: string) => url.includes('/actions/batch')
    ? Object.fromEntries(directMessages.map(message => [message.messageId, { ...actionDetails, content: message.content }]))
    : url.endsWith('/actions/pinned') ? [] : actionDetails);
});

afterEach(() => {
  cleanup();
});

describe('Messaging UX upgrades', () => {
  it('clusters consecutive messages, fetches actions in one batch, and preserves search context', async () => {
    render(<GroupChatHub />);

    await screen.findByRole('button', { name: 'Mở An Trần' });
    const log = screen.getByRole('log');
    expect(within(log).getByText('Bạn tới cầu Rồng chưa?')).toBeDefined();
    expect(within(log).getByText('Mình đang đứng gần quán cà phê nè')).toBeDefined();

    // One batch GET supplies every loaded message's actions.
    await waitFor(() => {
      const actionGets = mocks.chatRequest.mock.calls.filter(
        ([url, method]) =>
          typeof url === 'string' &&
          url.includes('/actions/batch') &&
          method === 'GET',
      );
      expect(actionGets.length).toBe(1);
    });

    // Search highlights matches while preserving surrounding messages in timeline.
    fireEvent.click(screen.getByRole('button', { name: 'Tìm trong tin nhắn đã tải' }));
    fireEvent.change(screen.getByPlaceholderText('Tìm trong các tin đã tải…'), {
      target: { value: 'cà phê' },
    });

    expect(screen.getByText('1/1')).toBeDefined();
    expect(within(log).getByText('Bạn tới cầu Rồng chưa?')).toBeDefined();
    expect(within(log).getByText('cà phê').tagName).toBe('MARK');
  });

  it('shows non-friend banner in direct chat and lets user send friend request', async () => {
    render(<GroupChatHub />);
    const banner = await screen.findByTestId('dm_friend_action_banner');
    expect(within(banner).getByText(/Hai bạn chưa kết bạn/)).toBeDefined();

    fireEvent.click(within(banner).getByRole('button', { name: 'Kết bạn' }));
    await waitFor(() => {
      expect(mocks.changeFriendship).toHaveBeenCalledWith(99, 'request');
    });
  });

  it('keeps composer emoji picker open across clicks and shares live location in direct chat', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({
        coords: {
          latitude: 16.0612,
          longitude: 108.2275,
          accuracy: 10,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      } as GeolocationPosition),
    );
    Object.defineProperty(globalThis.navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    render(<GroupChatHub />);
    await screen.findByRole('button', { name: 'Mở An Trần' });

    fireEvent.click(screen.getByRole('button', { name: 'Biểu tượng cảm xúc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chèn 😀' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chèn ❤️' }));
    const composer = screen.getByRole('textbox', { name: 'Nội dung tin nhắn' }) as HTMLTextAreaElement;
    expect(composer.value).toBe('😀❤️');
    expect(screen.getByRole('group', { name: 'Chọn biểu tượng cảm xúc' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm tiện ích' }));
    expect(screen.queryByRole('button', { name: /Chia sẻ và xem vị trí nhóm/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Chia sẻ vị trí trực tiếp/ }));
    await waitFor(() => {
      expect(mocks.shareConversationLocation).toHaveBeenCalledWith(
        expect.objectContaining({ id: 12, kind: 'direct' }),
        16.0612,
        108.2275,
        expect.any(String),
      );
    });
  });
});

it('revalidates friendship state when a peer changes it and after a conflict', async () => {
  render(<GroupChatHub />);
  await screen.findByRole('button', { name: 'Kết bạn' });
  mocks.fetchFriendships.mockResolvedValue([{ userId: 99, displayName: 'An Trần', avatarUrl: null, status: 'Pending', requestedByUserId: 99 }]);
  mocks.notify('friendship');
  const accept = await screen.findByRole('button', { name: 'Chấp nhận' });
  mocks.changeFriendship.mockRejectedValueOnce(new Error('conflict'));
  mocks.fetchFriendships.mockResolvedValue([]);
  fireEvent.click(accept);
  await screen.findByRole('button', { name: 'Kết bạn' });
  expect(screen.queryByRole('button', { name: 'Chấp nhận' })).toBeNull();
});

it('updates reactions, pins and search when the peer changes loaded messages', async () => {
  render(<GroupChatHub />);
  await screen.findByText('Mình đang đứng gần quán cà phê nè');
  fireEvent.click(screen.getByRole('button', { name: 'Tìm trong tin nhắn đã tải' }));
  fireEvent.change(screen.getByPlaceholderText('Tìm trong các tin đã tải…'), { target: { value: 'cà phê' } });
  expect(screen.getByText('1/1')).toBeTruthy();
  mocks.chatRequest.mockImplementation(async (url: string) => {
    if (url.includes('/actions/batch')) return {
      101: { senderName: 'An Trần', content: 'Bạn tới cầu Rồng chưa?', recalled: false, edited: false, pinned: true, reactions: { counts: { '🎉': 2 }, mine: null } },
      102: { senderName: 'An Trần', content: 'Tin nhắn đã được thu hồi', recalled: true, edited: false, pinned: false, reactions: { counts: {}, mine: null } },
    };
    if (url.endsWith('/actions/pinned')) return [{ id: 101, senderName: 'An Trần', content: 'Bạn tới cầu Rồng chưa?' }];
    return [];
  });
  mocks.notify('actions');
  expect(await screen.findByText('🎉 2')).toBeTruthy();
  expect(await screen.findByText('Tin đã ghim (1)')).toBeTruthy();
  expect(await screen.findByText('0/0')).toBeTruthy();
  expect(screen.queryByText('Mình đang đứng gần quán cà phê nè')).toBeNull();
});

'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { ROUTES } from '@/lib/routes';
import { fetchChatGroupConversations } from '@/features/traveler/groups/services/chatGroupApi';
import { fetchDirectConversations } from '@/features/traveler/groups/services/directChatApi';
import {
  type ShareConversationKind,
  shareItinerary,
} from '@/features/traveler/groups/services/itinerarySharesApi';
import { fetchGroupConversations } from '@/features/traveler/groups/services/travelGroupApi';

interface Conversation {
  key: string;
  kind: ShareConversationKind;
  id: number;
  name: string;
  label: string;
}

/** Newest page of each kind of conversation; closed groups cannot take new messages. */
async function loadConversations(): Promise<Conversation[]> {
  const [travel, chat, direct] = await Promise.allSettled([
    fetchGroupConversations(),
    fetchChatGroupConversations(),
    fetchDirectConversations(),
  ]);
  if (travel.status === 'rejected' && chat.status === 'rejected' && direct.status === 'rejected') {
    throw travel.reason;
  }
  return [
    ...(travel.status === 'fulfilled' ? travel.value.items : [])
      .filter((group) => group.status === 'Active')
      .map((group) => ({
        key: `travel_group:${group.groupId}`, kind: 'travel_group' as const, id: group.groupId,
        name: group.groupName, label: 'Nhóm chuyến đi',
      })),
    ...(chat.status === 'fulfilled' ? chat.value.items : [])
      .filter((group) => !group.isClosed)
      .map((group) => ({
        key: `chat_group:${group.groupId}`, kind: 'chat_group' as const, id: group.groupId,
        name: group.groupName, label: 'Nhóm chat',
      })),
    ...(direct.status === 'fulfilled' ? direct.value.items : []).map((conversation) => ({
      key: `direct:${conversation.conversationId}`, kind: 'direct' as const, id: conversation.conversationId,
      name: conversation.displayName, label: 'Tin nhắn riêng',
    })),
  ];
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** DN-04: sends a copy of one itinerary into a conversation, from the itinerary list. */
export function ShareItineraryToChatDialog({
  itineraryId,
  title,
  onClose,
}: {
  itineraryId: number;
  title: string;
  onClose: () => void;
}) {
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // One request id per conversation, so a retry after a lost answer does not post twice.
  const requestIds = useRef(new Map<string, string>());

  useEffect(() => {
    let active = true;
    loadConversations()
      .then((items) => {
        if (active) setConversations(items);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(messageOf(error, 'Không tải được danh sách cuộc trò chuyện.'));
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const target = conversations?.find((conversation) => conversation.key === selected) ?? null;

  const submit = async () => {
    if (!target) return;
    let clientRequestId = requestIds.current.get(target.key);
    if (!clientRequestId) {
      clientRequestId = crypto.randomUUID();
      requestIds.current.set(target.key, clientRequestId);
    }
    setSaving(true);
    setSendError(null);
    try {
      await shareItinerary({
        itineraryId,
        conversationKind: target.kind,
        conversationId: target.id,
        clientRequestId,
      });
      setSentTo(target.name);
    } catch (error) {
      setSendError(messageOf(error, 'Không chia sẻ được lịch trình. Vui lòng thử lại.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-itinerary-title"
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#ECEEEB] p-4">
          <div className="min-w-0">
            <h2 id="share-itinerary-title" className="text-base font-bold text-[#1C2928]">
              Chia sẻ lịch trình
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#5B6E69]">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Đóng"
            className="rounded-full px-2 text-lg leading-none text-[#5B6E69] hover:text-[#1C2928]"
          >
            ×
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          {sentTo ? (
            <div role="status" className="space-y-3 text-sm text-[#1C2928]">
              <p>
                Đã gửi bản sao lịch trình vào <strong>{sentTo}</strong>.
              </p>
              <Link href={ROUTES.messages} className="font-semibold text-[#174B4A] underline">
                Mở tin nhắn
              </Link>
            </div>
          ) : loadError ? (
            <div role="alert" className="space-y-3 text-sm text-rose-700">
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setLoadError(null);
                  setAttempt((n) => n + 1);
                }}
                className="rounded-xl border border-[#DCE2DD] px-3 py-1.5 text-xs font-semibold text-[#174B4A]"
              >
                Thử lại
              </button>
            </div>
          ) : !conversations ? (
            <p role="status" className="text-sm text-[#5B6E69]">Đang tải cuộc trò chuyện…</p>
          ) : conversations.length === 0 ? (
            <p className="text-sm text-[#5B6E69]">
              Bạn chưa có cuộc trò chuyện nào. Hãy mở{' '}
              <Link href={ROUTES.messages} className="font-semibold text-[#174B4A] underline">Tin nhắn</Link>{' '}
              để bắt đầu.
            </p>
          ) : (
            <fieldset disabled={saving} className="space-y-2">
              <legend className="sr-only">Chọn cuộc trò chuyện</legend>
              {conversations.map((conversation) => (
                <label
                  key={conversation.key}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#DCE2DD] p-3 text-sm"
                >
                  <input
                    type="radio"
                    name="share-conversation"
                    checked={selected === conversation.key}
                    onChange={() => {
                      setSelected(conversation.key);
                      setSendError(null);
                    }}
                    className="accent-[#174B4A]"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-[#1C2928]">{conversation.name}</span>
                    <span className="text-xs text-[#5B6E69]">{conversation.label}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {sendError ? (
            <p role="alert" className="mt-3 text-sm text-rose-700">{sendError}</p>
          ) : null}
        </div>

        {!sentTo && conversations && conversations.length > 0 ? (
          <footer className="border-t border-[#ECEEEB] p-4">
            <button
              type="button"
              disabled={!target || saving}
              onClick={() => void submit()}
              className="w-full rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? 'Đang chia sẻ…' : 'Gửi bản sao vào cuộc trò chuyện'}
            </button>
          </footer>
        ) : null}
      </div>
    </div>
  );
}

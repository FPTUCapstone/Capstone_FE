'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import type { AuthRole } from '@/features/auth/session/authSession';
import { ROUTES } from '@/lib/routes';
import { searchChatUsers, type ChatUser } from '../services/directChatApi';
import { fetchGroupConversations, type GroupMessageApiDto } from '../services/travelGroupApi';
import type { SplitBillData } from '../types/groupChatTypes';
import { useMessenger, chatError, compareMessengerThreads, groupThread, type Thread } from './useMessenger';
import { GroupAvatar } from './GroupAvatar';
import { MessageCard } from './MessageCard';
import { messageExcerpt, PinnedMessages, useLoadedMessageActions, parseReply } from './MessageActions';
import { ChatImageComposer } from './ChatImageComposer';
import { useChatDialog } from './useChatDialog';
import { CreatePollModal } from './CreatePollModal';
import { CreateExpenseModal } from './CreateExpenseModal';
import { BroadcastModal } from './BroadcastModal';
import { VietQrModal } from './VietQrModal';
import { FriendsPanel } from './FriendsPanel';
import { CreateGroupDialog } from './CreateGroupDialog';
import { GroupInvitationDialog } from './GroupInvitationDialog';
import { GroupDetailsDialog } from './GroupDetailsDialog';
import { JoinGroupDialog } from './JoinGroupDialog';
import { GroupHighlights } from './GroupHighlights';
import { EditGroupMessageDialog } from './EditGroupMessageDialog';
import { PollVotersDialog } from './PollVotersDialog';
import { ShareItineraryDialog } from './ShareItineraryDialog';
import { GroupLocationDialog } from './GroupLocationDialog';
import { formatThreadPreview, shareConversationLocation } from '../services/locationSharesApi';
import { fetchFriendships, changeFriendship, type Friendship } from '../services/friendshipsApi';

function formatSidebarTime(iso: string): string {
  const target = new Date(iso);
  const now = new Date();
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  if (fmtDate(target) === fmtDate(now)) {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
    }).format(target);
  }
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
  }).format(target);
}

function formatMessageSeparatorTime(iso: string): string {
  const target = new Date(iso);
  const now = new Date();
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  const time = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  }).format(target);
  if (fmtDate(target) === fmtDate(now)) return `Hôm nay · ${time}`;
  const day = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
  }).format(target);
  return `${day} · ${time}`;
}

const control = 'rounded-xl border border-brand-border bg-white px-3 py-2 text-sm font-semibold text-brand-navy transition hover:bg-brand-lightTeal focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const primaryControl = 'rounded-xl border border-brand-navy bg-brand-navy px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-teal focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export interface ConsoleChatSession {
  userId: number;
  role: AuthRole;
  fullName: string;
}

export function GroupChatHub({
  dock = false,
  embeddedInPartner = false,
  embeddedInConsole = false,
  consoleSession,
  onOpenChange,
}: {
  dock?: boolean;
  embeddedInPartner?: boolean;
  embeddedInConsole?: boolean;
  consoleSession?: ConsoleChatSession;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const { context, status } = useWebSession();
  if (consoleSession) {
    return (
      <Messenger
        key={`${consoleSession.userId}:${consoleSession.role}`}
        userId={consoleSession.userId}
        role={consoleSession.role}
        backHref={consoleSession.role === 'Staff' ? ROUTES.admin.staffDashboard : ROUTES.admin.dashboard}
        name={consoleSession.fullName}
        dock={dock}
        embeddedInPartner={embeddedInPartner}
        embeddedInConsole={embeddedInConsole}
        onOpenChange={onOpenChange}
      />
    );
  }
  if (dock && (status === 'restoring' || !context)) return null;
  if (status === 'restoring') {
    return (
      <main className="flex min-h-[calc(100dvh-6rem)] items-center justify-center bg-[#F7F5EF] px-4 py-12 text-[#1C2928]">
        <div role="status" className="flex flex-col items-center gap-3 rounded-2xl border border-[#DCE2DD] bg-white px-8 py-8 text-center shadow-soft">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#5B6E69]">Đang khôi phục phiên đăng nhập…</p>
        </div>
      </main>
    );
  }
  if (!context) {
    return (
      <main className="flex min-h-[calc(100dvh-6rem)] items-center justify-center bg-[#F7F5EF] px-4 py-12 text-[#1C2928]">
        <section className="w-full max-w-md space-y-6 rounded-3xl border border-[#DCE2DD] bg-white p-8 text-center shadow-soft">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E8F0EA] text-[#174B4A]">
            <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              <line x1="8" y1="9" x2="16" y2="9" />
              <line x1="8" y1="13" x2="13" y2="13" />
            </svg>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1C2928]">Trò chuyện TripMate</h1>
            <p className="text-sm leading-relaxed text-[#5B6E69]">
              Đăng nhập để xem nhóm du lịch của bạn, chia sẻ lịch trình, bình chọn, chia tiền VietQR và nhắn tin riêng.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#103B39]"
              href={`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.messages)}`}
            >
              <span>Đăng nhập để trò chuyện</span>
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </Link>
            <Link
              className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#DCE2DD] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF]"
              href={ROUTES.pois}
            >
              Khám phá điểm đến
            </Link>
          </div>
        </section>
      </main>
    );
  }
  return <Messenger key={`${context.userId}:${context.role}`} userId={context.userId} role={context.role} backHref={context.role === 'Traveler' ? ROUTES.myItineraries : getRoleWorkspaceDestination(context)} name={context.fullName} dock={dock} embeddedInPartner={embeddedInPartner} embeddedInConsole={embeddedInConsole} onOpenChange={onOpenChange} />;
}

function NewConversation({ onClose, onOpen }: { onClose: () => void; onOpen: (userId: number, signal?: AbortSignal) => Promise<void> }) {
  const ref = useChatDialog(onClose);
  const lifetime = useRef(new AbortController());
  useEffect(() => { const abort = new AbortController(); lifetime.current = abort; return () => abort.abort(); }, []);
  const [query, setQuery] = useState(''); const [users, setUsers] = useState<ChatUser[]>([]);
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [loading, setLoading] = useState(false); const [opening, setOpening] = useState(false); const [error, setError] = useState('');
  const [searchedFor, setSearchedFor] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    fetchFriendships(abort.signal)
      .then((rows) => {
        if (!abort.signal.aborted) {
          setFriends(rows.filter((f) => f.status === 'Accepted'));
        }
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setUsers([]); setError('');
      if (!/^[0-9]{10,11}$/.test(query.trim())) { setLoading(false); return; }
      setLoading(true);
      try { const rows = await searchChatUsers(query, abort.signal); if (!abort.signal.aborted) setUsers(rows); }
      catch (e) { if (!abort.signal.aborted) setError(chatError(e)); }
      finally { if (!abort.signal.aborted) { setLoading(false); setSearchedFor(query.trim()); } }
    }, 300);
    return () => { abort.abort(); clearTimeout(timer); };
  }, [query]);
  return <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="new-chat-title" className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl bg-white p-5 shadow-lg">
    <div className="flex items-center justify-between gap-3"><h2 id="new-chat-title" className="text-lg font-bold">Cuộc trò chuyện mới</h2><button className={control} onClick={onClose} aria-label="Đóng">×</button></div>
    <label className="block text-sm">Tìm người dùng<input autoComplete="off" maxLength={100} className="mt-2 w-full rounded-xl border border-brand-border p-3" value={query} onChange={e => { setQuery(e.target.value); setUsers([]); }} placeholder="Nhập số điện thoại (10–11 chữ số)" disabled={opening} /></label>
    <p className="text-xs text-brand-textSecondary">Chỉ hiển thị tên và ảnh đại diện. Không công khai email hoặc số điện thoại.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{/^[0-9]{10,11}$/.test(query.trim()) && (loading || searchedFor !== query.trim()) ? <p role="status">Đang tìm…</p> : /^[0-9]{10,11}$/.test(query.trim()) && !users.length && !error && <p className="text-sm">Không tìm thấy người dùng phù hợp.</p>}
    <ul className="divide-y divide-brand-border">{users.map(u => <li key={u.userId}><button className="w-full rounded-xl p-3 text-left hover:bg-brand-lightTeal disabled:opacity-50" disabled={opening} onClick={async () => { setOpening(true); setError(''); try { await onOpen(u.userId, lifetime.current.signal); if (!lifetime.current.signal.aborted) onClose(); } catch (e) { if (!lifetime.current.signal.aborted) setError(chatError(e)); } finally { if (!lifetime.current.signal.aborted) setOpening(false); } }}>{u.displayName}<span className="ml-2 text-xs text-brand-textSecondary">Nhắn tin</span></button></li>)}</ul>
    {!query.trim() && friends.length > 0 && (
      <section className="space-y-2 border-t border-brand-border pt-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-textSecondary">Bạn bè của bạn</h3>
        <ul className="divide-y divide-brand-border">
          {friends.map((friend) => (
            <li key={friend.userId}>
              <button
                type="button"
                disabled={opening}
                className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-brand-lightTeal disabled:opacity-50"
                onClick={async () => {
                  setOpening(true);
                  setError('');
                  try {
                    await onOpen(friend.userId, lifetime.current.signal);
                    if (!lifetime.current.signal.aborted) onClose();
                  } catch (e) {
                    if (!lifetime.current.signal.aborted) setError(chatError(e));
                  } finally {
                    if (!lifetime.current.signal.aborted) setOpening(false);
                  }
                }}
              >
                <GroupAvatar title={friend.displayName} avatarUrl={friend.avatarUrl} />
                <span className="min-w-0 flex-1 truncate font-semibold text-brand-textPrimary">{friend.displayName}</span>
                <span className="text-xs font-semibold text-brand-teal">Nhắn tin</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )}
  </div></div>;
}

function Messenger({ userId, role, backHref, name, dock = false, embeddedInPartner = false, embeddedInConsole = false, onOpenChange }: { userId: number; role: AuthRole; backHref: string; name: string; dock?: boolean; embeddedInPartner?: boolean; embeddedInConsole?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [dockView, setDockView] = useState<'closed' | 'chat'>('closed');
  const [listOpen, setListOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [minimized, setMinimized] = useState<Thread[]>([]);
  const listRef = useRef<HTMLElement>(null);
  const pendingSearchFocus = useRef(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const stream = useRef<HTMLDivElement>(null); const tail = useRef<HTMLDivElement>(null); const nearBottom = useRef(true);
  const openingAbort = useRef<AbortController | null>(null);
  useEffect(() => () => openingAbort.current?.abort(), []);
  useEffect(() => () => { if (dock) onOpenChange?.(false); }, [dock, onOpenChange]);
  const chat = useMessenger(userId, role, !dock || dockView === 'chat', !dock);
  useEffect(() => {
    if (!dock) return;
    const toggle = () => { window.dispatchEvent(new Event('tripmate:open-messenger')); openingAbort.current?.abort(); setListOpen(old => !old); };
    window.addEventListener('tripmate:toggle-messenger', toggle);
    return () => window.removeEventListener('tripmate:toggle-messenger', toggle);
  }, [dock]);
  useEffect(() => {
    if (!dock || !listOpen) return;
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && !listRef.current?.contains(target) && !target.closest('[data-messenger-toggle]')) { openingAbort.current?.abort(); setListOpen(false); }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      event.preventDefault(); openingAbort.current?.abort(); setListOpen(false);
      document.querySelector<HTMLElement>('[data-messenger-toggle]')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [dock, listOpen]);
  useEffect(() => {
    if (!dock) return;
    window.dispatchEvent(new CustomEvent('tripmate:messenger-state', { detail: { expanded: listOpen, unread: chat.threads.reduce((sum, thread) => sum + thread.unread, 0) } }));
  }, [dock, listOpen, chat.threads]);
  useEffect(() => {
    if (!dock) return;
    const support = (event: Event) => {
      const isOpen = (event as CustomEvent<{ open?: boolean }>).detail?.open === true;
      setSupportOpen(isOpen);
      if (!isOpen) return;
      setListOpen(false);
      if (dockView === 'chat' && chat.selected) setMinimized(old => [...old.filter(t => t.key !== chat.selected!.key), chat.selected!].slice(-5));
      setDockView('closed');
    };
    window.addEventListener('tripmate:support-state', support);
    window.dispatchEvent(new Event('tripmate:request-support-state'));
    return () => window.removeEventListener('tripmate:support-state', support);
  }, [dock, dockView, chat.selected]);
  const visibleMinimized = useMemo(() => {
    if (chat.loading) return minimized;
    return minimized.flatMap(thread => {
      const current = chat.threads.find(item => item.key === thread.key);
      return current ? [current] : [];
    });
  }, [minimized, chat.threads, chat.loading]);
  const openThread = (thread: Thread) => {
    if (dock) window.dispatchEvent(new Event('tripmate:open-messenger'));
    openingAbort.current?.abort();
    if (dock && dockView === 'chat' && chat.selected && chat.selected.key !== thread.key) {
      const current = chat.selected;
      setMinimized(old => [...(chat.loading ? old : old.filter(t => chat.threads.some(item => item.key === t.key))).filter(t => t.key !== current.key && t.key !== thread.key), current].slice(-5));
    }
    setMinimized(old => old.filter(t => t.key !== thread.key));
    chat.select(thread); setEmojiOpen(false); setDetail(true); setListOpen(false); setDockView('chat'); setMessageSearch(''); setSearchMatchIdx(0); setShowSearch(false); setActions(false); setShowScrollBottom(false); setLocationError(''); nearBottom.current = true;
  };
  const minimize = () => {
    if (chat.selected) {
      const current = chat.selected;
      setMinimized(old => [...(chat.loading ? old : old.filter(t => chat.threads.some(item => item.key === t.key))).filter(t => t.key !== current.key), current].slice(-5));
    }
    setDockView('closed');
  };

  const [filter, setFilter] = useState<'all' | 'unread' | 'group' | 'direct'>('all');
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [locationThread, setLocationThread] = useState<Thread | null>(null);
  const [shareThread, setShareThread] = useState<Thread | null>(null);
  const pendingShareOperations = useRef(new Map<string, string>());
  const shareRequestIdFor = (operationId: string) => {
    const requestId = pendingShareOperations.current.get(operationId) ?? crypto.randomUUID();
    pendingShareOperations.current.set(operationId, requestId);
    return requestId;
  };
  const [invitationGroup, setInvitationGroup] = useState<number | null>(null);
  const [groupDetailsOpen, setGroupDetailsOpen] = useState(false);
  const [leaveRequested, setLeaveRequested] = useState(false);
  const [joinGroupOpen, setJoinGroupOpen] = useState(false);
  const [editing, setEditing] = useState<GroupMessageApiDto | null>(null);
  const [voters, setVoters] = useState<GroupMessageApiDto | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false); const [query, setQuery] = useState('');
  const [people, setPeople] = useState<ChatUser[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState('');
  const [openingPerson, setOpeningPerson] = useState<number | null>(null);
  const openingRef = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      if (!/^[0-9]{10,11}$/.test(query.trim())) return;
      setPeopleLoading(true);
      try { const rows = await searchChatUsers(query, abort.signal); if (!abort.signal.aborted) setPeople(rows); }
      catch (error) { if (!abort.signal.aborted) setPeopleError(chatError(error)); }
      finally { if (!abort.signal.aborted) setPeopleLoading(false); }
    }, 300);
    return () => { abort.abort(); clearTimeout(timer); };
  }, [query]);
  const [messageSearch, setMessageSearch] = useState(''); const [showSearch, setShowSearch] = useState(false);
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [dmFriendshipState, setDmFriendshipState] = useState<{ otherId: number; value: Friendship | 'none' } | null>(null);
  const [dmFriendBusy, setDmFriendBusy] = useState(false);
  const [dmFriendErrorState, setDmFriendErrorState] = useState<{ otherId: number; msg: string } | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [detail, setDetail] = useState(false); const [actions, setActions] = useState(false);
  const [modal, setModal] = useState<'poll' | 'expense' | 'broadcast' | 'rollcall' | 'new' | null>(null);
  const [qr, setQr] = useState<{ data: SplitBillData; message: GroupMessageApiDto } | null>(null);
  const [rollTitle, setRollTitle] = useState(''); const [rollError, setRollError] = useState('');
  const hasDialog = shareThread !== null || locationThread !== null || groupDetailsOpen || joinGroupOpen || editing !== null || voters !== null || invitationGroup !== null || createGroupOpen || friendsOpen || modal !== null || qr !== null;
  useEffect(() => {
    if (!pendingSearchFocus.current) return;
    if (supportOpen || (dock && !listOpen)) {
      pendingSearchFocus.current = false;
      return;
    }
    if (hasDialog) return;
    // Focus only after React has revealed the picker and removed the dialog.
    // This also handles /messages, where returning to the list changes detail.
    const input = listRef.current?.querySelector<HTMLInputElement>('input');
    if (!input || input.getClientRects().length === 0) return;
    input.focus({ preventScroll: true });
    if (document.activeElement === input) pendingSearchFocus.current = false;
  }, [dock, listOpen, detail, hasDialog, supportOpen]);
  useEffect(() => {
    if (dock) onOpenChange?.(dockView !== 'closed' || listOpen || visibleMinimized.length > 0 || friendsOpen || createGroupOpen || invitationGroup !== null || groupDetailsOpen || joinGroupOpen || editing !== null || voters !== null || modal !== null || locationThread !== null || shareThread !== null);
  }, [dock, dockView, listOpen, visibleMinimized.length, onOpenChange, friendsOpen, createGroupOpen, invitationGroup, groupDetailsOpen, joinGroupOpen, editing, voters, modal, locationThread, shareThread]);
  const closed = chat.selected?.isClosed === true || chat.selected?.group?.status === 'Closed';
  const cannotSend = closed || chat.blocked;
  useEffect(() => { if (closed) { setActions(false); setEmojiOpen(false); } }, [closed]);
  const canManageGroupNotices = role === 'TourOperator' || (chat.selected?.kind === 'group' && chat.selected.group?.hostUserId === userId);
  const toolMenuItems: readonly ['poll' | 'expense' | 'broadcast' | 'rollcall', string][] = canManageGroupNotices
    ? [['poll', 'Tạo bình chọn'], ['expense', 'Chia tiền (VietQR)'], ['broadcast', 'Phát thông báo nhóm'], ['rollcall', 'Tạo điểm danh']]
    : [['poll', 'Tạo bình chọn'], ['expense', 'Chia tiền (VietQR)']];
  const threads = useMemo(() => chat.threads.filter(t => (filter === 'all' || (filter === 'unread' ? t.unread > 0 : t.kind === filter)) && t.title.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))).sort(compareMessengerThreads), [chat.threads, filter, query]);
  const unreadThreadCount = useMemo(() => chat.threads.filter(t => t.unread > 0).length, [chat.threads]);
  const directOtherId = chat.selected?.kind === 'direct' ? chat.selected.direct?.otherUserId : undefined;
  const dmFriendship = directOtherId && dmFriendshipState?.otherId === directOtherId ? dmFriendshipState.value : null;
  const dmFriendError = directOtherId && dmFriendErrorState?.otherId === directOtherId ? dmFriendErrorState.msg : '';
  useEffect(() => {
    if (!directOtherId) return;
    const abort = new AbortController();
    fetchFriendships(abort.signal)
      .then((rows) => {
        if (abort.signal.aborted) return;
        setDmFriendshipState({ otherId: directOtherId, value: rows.find((row) => row.userId === directOtherId) ?? 'none' });
      })
      .catch(() => { if (!abort.signal.aborted) setDmFriendshipState(null); });
    return () => abort.abort();
  }, [directOtherId, detail, dockView, chat.friendshipRevision]);
  const runDmFriendAction = async (action: 'request' | 'accept' | 'decline' | 'cancel') => {
    if (!directOtherId || dmFriendBusy) return;
    setDmFriendBusy(true);
    setDmFriendErrorState(null);
    try {
      await changeFriendship(directOtherId, action);
      setDmFriendshipState(current => current?.otherId === directOtherId ? null : current);
      chat.refreshFriendships();
    } catch (error) {
      setDmFriendErrorState({ otherId: directOtherId, msg: chatError(error) });
      setDmFriendshipState(current => current?.otherId === directOtherId ? null : current);
      chat.refreshFriendships();
    } finally {
      setDmFriendBusy(false);
    }
  };
  const sendCurrentLocation = () => {
    if (!chat.selected || locationBusy) return;
    const targetThread = chat.selected;
    setActions(false);
    setLocationError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Trình duyệt không hỗ trợ chia sẻ vị trí.');
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await shareConversationLocation(
            targetThread,
            position.coords.latitude,
            position.coords.longitude,
            crypto.randomUUID(),
          );
          nearBottom.current = true;
          chat.select(targetThread);
          void chat.refresh();
        } catch (error) {
          setLocationError(chatError(error));
        } finally {
          setLocationBusy(false);
        }
      },
      () => {
        setLocationBusy(false);
        setLocationError('Không lấy được vị trí. Hãy kiểm tra quyền truy cập vị trí của trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  };
  const [pinNotice, setPinNotice] = useState<{ threadKey: string } | null>(null);
  useEffect(() => {
    if (!pinNotice) return;
    const timer = setTimeout(() => setPinNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [pinNotice]);
  const actionRevision = chat.actionRevision;
  const messageActions = useLoadedMessageActions(chat.selected, chat.messages, actionRevision);
  const messageDetails = messageActions.details;
  const [jumpTarget, setJumpTarget] = useState<string | null>(null);
  const trimmedMsgSearch = messageSearch.trim().toLocaleLowerCase('vi');
  const matchedMessageIds = useMemo(
    () =>
      trimmedMsgSearch
        ? chat.messages
            .filter(m => {
              const detail = messageDetails[m.messageId];
              if (m.recalled || detail?.recalled) return false;
              const content = detail?.content ?? m.content;
              return (parseReply(content)?.body ?? content).toLocaleLowerCase('vi').includes(trimmedMsgSearch);
            })
            .map(m => m.messageId)
        : [],
    [chat.messages, messageDetails, trimmedMsgSearch],
  );
  const safeSearchIdx = matchedMessageIds.length ? Math.min(searchMatchIdx, matchedMessageIds.length - 1) : 0;
  const activeSearchMatchId = matchedMessageIds.length ? matchedMessageIds[safeSearchIdx] : null;
  const stepSearchMatch = (delta: -1 | 1) => {
    if (!matchedMessageIds.length) return;
    const nextIdx = (safeSearchIdx + delta + matchedMessageIds.length) % matchedMessageIds.length;
    setSearchMatchIdx(nextIdx);
    nearBottom.current = false;
    setJumpTarget('chat-message-' + String(matchedMessageIds[nextIdx]));
  };
  useEffect(() => {
    const resize = () => {
      const textarea = composerRef.current;
      if (!textarea) return;
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight + 2, 40), Math.max(80, Math.min(window.innerHeight * 0.45, 360, (textarea.closest('main')?.clientHeight || 440) - 150)))}px`;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [chat.draft, dockView]);
  const lastId = chat.messages.at(-1)?.messageId;
  useEffect(() => { if (nearBottom.current && !messageSearch) tail.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }); }, [lastId, messageSearch]);
  useEffect(() => {
    if (!jumpTarget) return;
    const target = document.getElementById(jumpTarget);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
    const reset = requestAnimationFrame(() => setJumpTarget(null));
    return () => cancelAnimationFrame(reset);
  }, [jumpTarget]);

  const [reply, setReply] = useState<{ threadKey: string; quote: string; prefix: string } | null>(null);
  const activeReply = reply?.threadKey === chat.selected?.key ? reply : null;
  const replySourceId = Number(activeReply?.prefix.match(/^tripmate:reply:(\d+)/)?.[1]);
  const replySource = messageDetails[replySourceId];
  const activeReplyQuote = replySource ? '↪ ' + messageExcerpt(replySource.content) : activeReply?.quote;
  const sendText = async () => {
    nearBottom.current = true;
    const content = activeReply ? activeReply.prefix + chat.draft.trim() : chat.draft;
    if (await chat.send('text', content)) setReply(current => current === activeReply ? null : current);
  };
  const headerControl = dock ? 'grid size-8 shrink-0 place-items-center rounded-full text-brand-teal hover:bg-brand-lightTeal focus-visible:outline-2 max-sm:min-h-11 max-sm:min-w-9' : control;
  const composerControl = dock ? 'grid size-8 shrink-0 place-items-center rounded-full text-brand-teal hover:bg-brand-lightTeal focus-visible:outline-2' : control;
  const finishModal = async (type: string, content: string, data: object) => chat.send(type, content, data);
  const embedded = embeddedInPartner || embeddedInConsole;
  const ChatPaneTag = dock || embedded ? 'section' : 'main';
  return <div className={dock ? 'pointer-events-none fixed inset-0 z-40 font-sans text-sm leading-relaxed text-brand-textPrimary' : embedded ? 'flex h-[calc(100dvh-5.5rem)] min-h-96 overflow-hidden rounded-2xl border border-brand-border bg-white font-sans text-sm leading-relaxed text-brand-textPrimary shadow-xs' : 'mx-auto flex h-[calc(100dvh-7rem)] min-h-0 max-w-[1440px] overflow-hidden rounded-2xl border border-brand-border bg-white font-sans text-sm leading-relaxed text-brand-textPrimary shadow-sm sm:my-4 sm:h-[calc(100dvh-8rem)]'}>
    <aside data-messenger-picker={listOpen ? "open" : "closed"} id={dock ? "tripmate-messenger-picker" : undefined} onKeyDown={event => { if (dock && event.key === 'Escape') { setListOpen(false); document.querySelector<HTMLElement>('[data-messenger-toggle]')?.focus(); } }} ref={listRef} hidden={dock && !listOpen} aria-label="Danh sách trò chuyện" className={dock ? `pointer-events-auto fixed right-3 sm:right-4 top-[72px] z-20 max-h-[calc(100dvh-5.5rem)] w-[360px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xl ${listOpen ? 'flex' : 'hidden'}` : `w-full shrink-0 flex-col border-r border-brand-border bg-white md:flex md:w-80 lg:w-96 ${detail ? 'hidden' : 'flex'}`}>
      <div className="space-y-2 border-b border-brand-border p-3">
        <div className="flex items-center gap-2">
          {!dock && !embedded && <Link className="grid size-10 shrink-0 place-items-center rounded-full text-brand-teal hover:bg-brand-lightTeal" href={backHref} aria-label="Quay lại TripMate"><span className="material-symbols-outlined" aria-hidden="true">arrow_back</span></Link>}
          <h1 className="min-w-0 flex-1 pl-1 text-xl font-bold tracking-tight">Tin nhắn</h1>
          <button type="button" className="grid size-9 shrink-0 place-items-center rounded-full text-brand-teal hover:bg-brand-lightTeal" onClick={() => setModal('new')} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới"><span className="material-symbols-outlined !text-[20px]" aria-hidden="true">edit_square</span></button>
          {dock && (
            <>
              <Link
                href={ROUTES.messages}
                onClick={() => { openingAbort.current?.abort(); setListOpen(false); }}
                aria-label="Mở toàn màn hình"
                title="Mở toàn màn hình"
                className="grid size-9 shrink-0 place-items-center rounded-full text-brand-teal hover:bg-brand-lightTeal"
              >
                <span className="material-symbols-outlined !text-[20px]" aria-hidden="true">open_in_full</span>
              </Link>
              <button
                type="button"
                onClick={() => { openingAbort.current?.abort(); setListOpen(false); }}
                aria-label="Đóng danh sách tin nhắn"
                title="Đóng"
                className="grid size-9 shrink-0 place-items-center rounded-full text-brand-textSecondary hover:bg-brand-surface hover:text-brand-textPrimary"
              >
                <span className="material-symbols-outlined !text-[20px]" aria-hidden="true">close</span>
              </button>
            </>
          )}
        </div>
        <label className="flex items-center gap-2 rounded-full bg-brand-surface px-3 text-brand-textSecondary"><span className="material-symbols-outlined !text-[18px] leading-none" aria-hidden="true">search</span><span className="sr-only">Tìm hội thoại đã tải</span><input className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none" placeholder="Tìm hội thoại hoặc nhập số điện thoại…" value={query} onChange={e => { setQuery(e.target.value); setPeople([]); setPeopleError(''); setPeopleLoading(/^[0-9]{10,11}$/.test(e.target.value.trim())); }} /></label>
        <div className="flex gap-1 overflow-x-auto" aria-label="Lọc hội thoại">{([['all', 'Tất cả'], ['unread', 'Chưa đọc'], ['group', 'Nhóm'], ['direct', 'Riêng tư']] as const).map(([value, label]) => <button key={value} aria-label={label} aria-pressed={filter === value} className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold transition ${filter === value ? 'bg-brand-lightTeal text-brand-teal' : 'text-brand-textSecondary hover:bg-brand-surface'}`} onClick={() => setFilter(value)}><span>{label}</span>{value === 'unread' && unreadThreadCount > 0 && <span className="rounded-full bg-brand-navy px-1.5 py-0.5 text-[10px] leading-none text-white">{unreadThreadCount}</span>}</button>)}</div>
        <div className="flex items-center gap-1 border-t border-brand-border pt-2" aria-label="Tiện ích hội thoại">
          <button type="button" title="Tạo nhóm mới" aria-label="Tạo nhóm mới" className="flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-xs font-semibold text-brand-teal hover:bg-brand-lightTeal max-sm:min-h-11" onClick={() => setCreateGroupOpen(true)}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">group_add</span><span>Tạo nhóm</span></button>
          <button type="button" title="Bạn bè và lời mời" aria-label="Bạn bè và lời mời" className="flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-xs font-semibold text-brand-teal hover:bg-brand-lightTeal max-sm:min-h-11" onClick={() => setFriendsOpen(true)}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">contacts</span><span>Bạn bè</span></button>
          {role === 'Traveler' && <button type="button" title="Nhập mã mời nhóm du lịch" aria-label="Nhập mã mời nhóm du lịch" className="flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-xs font-semibold text-brand-teal hover:bg-brand-lightTeal max-sm:min-h-11" onClick={() => setJoinGroupOpen(true)}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">login</span><span>Nhập mã mời</span></button>}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{chat.loading && <div role="status" className="space-y-2 p-3"><span className="sr-only">Đang tải hội thoại…</span>{[0, 1, 2, 3, 4].map((slot) => <div key={slot} className="flex animate-pulse items-center gap-3 rounded-xl p-2"><span className="size-11 shrink-0 rounded-full bg-brand-surface" /><div className="min-w-0 flex-1 space-y-2"><div className="h-3.5 w-2/3 rounded bg-brand-surface" /><div className="h-3 w-4/5 rounded bg-brand-surface" /></div></div>)}</div>}{chat.listError && <div role="alert" className="space-y-2 p-4 text-sm text-red-700"><p>{chat.listError}</p><button className={control} onClick={() => void chat.refresh()}>Thử tải lại</button></div>}{!chat.loading && !chat.listError && !threads.length && <p className="p-6 text-sm text-brand-textSecondary">{query ? 'Không tìm thấy hội thoại phù hợp trong danh sách đã tải.' : filter === 'unread' ? 'Bạn đã đọc hết tin nhắn trong danh sách đã tải.' : filter === 'group' ? 'Chưa có hội thoại nhóm trong danh sách đã tải.' : filter === 'direct' ? 'Chưa có tin nhắn riêng. Tìm người để bắt đầu trò chuyện.' : 'Chưa có cuộc trò chuyện. Tham gia nhóm hoặc bắt đầu tin nhắn riêng.'}</p>}
        {/^[0-9]{10,11}$/.test(query.trim()) && <section className="border-b border-brand-border p-3" aria-label="Người dùng tìm thấy"><h2 className="mb-2 text-xs font-semibold text-brand-textSecondary">Người dùng</h2>{peopleLoading && <p role="status" className="py-2 text-xs">Đang tìm người…</p>}{peopleError && <p role="alert" className="text-xs text-red-700">{peopleError}</p>}{!peopleLoading && !peopleError && people.length === 0 && <p className="text-xs text-brand-textSecondary">Không tìm thấy người dùng phù hợp.</p>}{people.map(person => <button key={person.userId} className="flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal disabled:opacity-50" disabled={openingPerson !== null} onClick={async () => {
          if (openingRef.current) return;
          openingRef.current = true; setOpeningPerson(person.userId); setPeopleError('');
          const previous = chat.selected;
          const abort = new AbortController(); openingAbort.current = abort;
          try { await chat.openDirect(person.userId, abort.signal); if (abort.signal.aborted) return; if (dock && dockView === 'chat' && previous) setMinimized(old => [...old.filter(t => t.key !== previous.key && t.direct?.otherUserId !== person.userId), ...(previous.direct?.otherUserId === person.userId ? [] : [previous])].slice(-5)); setDetail(true); setListOpen(false); setDockView('chat'); }
          catch (error) { if (!abort.signal.aborted) setPeopleError(chatError(error)); }
          finally { openingRef.current = false; setOpeningPerson(null); }
        }}><span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-lightTeal font-semibold text-brand-teal" aria-hidden="true">{person.displayName.trim().slice(0, 1)}</span><span className="min-w-0 flex-1 truncate font-semibold">{person.displayName}</span><span className="text-xs text-brand-textSecondary">Nhắn tin</span></button>)}</section>}
        {threads.map(t => <button key={t.key} aria-label={`Mở ${t.title}`} aria-current={t.key === chat.selected?.key ? 'true' : undefined} className={`mx-2 my-1 flex w-[calc(100%_-_1rem)] min-w-0 items-center gap-3 rounded-xl p-3 text-left transition hover:bg-brand-lightTeal ${chat.selected?.key === t.key ? 'bg-brand-lightTeal' : ''}`} onClick={() => openThread(t)}><GroupAvatar title={t.title} avatarUrl={t.kind === 'group' ? (t.avatarUrl ?? t.group?.avatarUrl) : t.direct?.avatarUrl} /><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className={`min-w-0 flex-1 truncate text-sm ${t.unread > 0 ? 'font-bold text-brand-textPrimary' : 'font-semibold text-brand-textPrimary'}`}>{t.title}</span>{t.updatedAt && Number.isFinite(Date.parse(t.updatedAt)) && <time className={`shrink-0 text-[11px] ${t.unread > 0 ? 'font-semibold text-brand-teal' : 'text-brand-textSecondary'}`} dateTime={t.updatedAt}>{formatSidebarTime(t.updatedAt)}</time>}</span><span className={`mt-1 block truncate text-xs ${t.unread > 0 ? 'font-semibold text-brand-textPrimary' : 'text-brand-textSecondary'}`}>{formatThreadPreview(t.preview)}</span><span className="mt-1 block text-[11px] text-brand-textSecondary">{t.kind === 'direct' ? 'Tin riêng' : t.chatGroup ? 'Nhóm chat' : t.group?.itinerarySourceType === 'BookedTour' ? 'Nhóm tour' : 'Nhóm lịch trình'}{t.group?.status === 'Closed' ? ' · Đã đóng' : ''}</span></span>{t.unread > 0 && <span aria-label={`${t.unread} tin chưa đọc`} className="shrink-0 rounded-full bg-brand-teal px-2 py-0.5 text-xs font-bold text-white">{t.unread}</span>}</button>)}{chat.hasMoreThreads && <button className={`${control} m-4`} onClick={() => void chat.loadMoreThreads()}>Tải thêm hội thoại</button>}
      </div>
    </aside>
    <ChatPaneTag hidden={dock && dockView !== 'chat'} aria-label={dock ? 'Cửa sổ trò chuyện' : undefined} className={dock ? `pointer-events-auto fixed bottom-20 right-2 sm:bottom-2 sm:right-20 h-[440px] max-h-[calc(100dvh-10rem)] w-[327px] max-w-[calc(100vw-1.5rem)] sm:max-w-[calc(100vw-6rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-brand-border bg-brand-surface shadow-xl ${dockView === 'chat' ? 'flex' : 'hidden'}` : `min-w-0 flex-1 flex-col bg-brand-surface md:flex ${detail ? 'flex' : 'hidden'}`}>
      {chat.selected ? <>
        <header className={`flex items-center border-b border-brand-border bg-white ${dock ? 'gap-1 px-2 py-1.5' : 'gap-3 p-4'}`}><button className={`${control} md:hidden`} aria-label="Quay lại danh sách" onClick={() => { setDetail(false); if (dock) { setListOpen(true); setDockView('closed'); } }}>←</button><GroupAvatar title={chat.selected.title} avatarUrl={chat.selected.kind === 'group' ? (chat.selected.avatarUrl ?? chat.selected.group?.avatarUrl) : chat.selected.direct?.avatarUrl} sizeClass={dock ? 'size-8' : 'size-10'} textClass={dock ? 'text-xs' : 'text-sm'} /><button type="button" aria-label={chat.selected.kind === 'group' ? 'Thông tin nhóm và thành viên' : 'Thông tin cuộc trò chuyện'} disabled={chat.selected.kind !== 'group'} onClick={() => { setLeaveRequested(false); setGroupDetailsOpen(true); }} className="min-w-0 flex-1 rounded-lg py-1 text-left hover:bg-brand-lightTeal disabled:hover:bg-transparent"><h2 className={`truncate font-semibold ${dock ? 'text-[13px]' : ''}`}>{chat.selected.title}</h2><p className="text-[11px] text-brand-textSecondary">{chat.selected.kind === 'group' ? `${chat.selected.group?.memberCount} thành viên · Xem nhóm` : 'Tin nhắn riêng 1–1'}</p></button>{dock && <><button className={headerControl} aria-label="Thu nhỏ cuộc trò chuyện" onClick={minimize}>−</button><button className={headerControl} aria-label="Đóng cuộc trò chuyện" onClick={() => { setMinimized(old => old.filter(t => t.key !== chat.selected?.key)); setDockView('closed'); }}>×</button></>}<button className={dock ? headerControl : 'grid size-9 shrink-0 place-items-center rounded-full border border-brand-border bg-white text-brand-navy hover:bg-brand-lightTeal focus-visible:outline-2'} onClick={() => setShowSearch(s => !s)} aria-label="Tìm trong tin nhắn đã tải" title="Tìm trong tin nhắn đã tải"><span className="material-symbols-outlined !text-[18px] leading-none" aria-hidden="true">search</span></button></header>
        {showSearch && (
          <div className="flex flex-wrap items-center gap-2 border-b border-brand-border bg-white px-3 py-2">
            <input
              className="min-w-0 flex-1 rounded-xl border border-brand-border bg-brand-surface px-3 py-1.5 text-sm"
              placeholder="Tìm trong các tin đã tải…"
              value={messageSearch}
              onChange={(e) => {
                setMessageSearch(e.target.value);
                setSearchMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matchedMessageIds.length) {
                  e.preventDefault();
                  stepSearchMatch(e.shiftKey ? -1 : 1);
                }
              }}
            />
            {trimmedMsgSearch && (
              <span className="shrink-0 text-xs font-semibold text-brand-textSecondary">
                {matchedMessageIds.length ? `${safeSearchIdx + 1}/${matchedMessageIds.length}` : '0/0'}
              </span>
            )}
            <button type="button" className={control} disabled={!matchedMessageIds.length} onClick={() => stepSearchMatch(-1)} aria-label="Kết quả trước">↑</button>
            <button type="button" className={control} disabled={!matchedMessageIds.length} onClick={() => stepSearchMatch(1)} aria-label="Kết quả tiếp theo">↓</button>
            <button className={control} onClick={() => { setMessageSearch(''); setSearchMatchIdx(0); setShowSearch(false); }} aria-label="Đóng tìm kiếm">×</button>
          </div>
        )}
        {chat.selected.kind === 'direct' && dmFriendship && (dmFriendship === 'none' || dmFriendship.status !== 'Accepted') && (
          <div data-testid="dm_friend_action_banner" className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border bg-brand-lightTeal/70 px-3 py-2 text-xs text-brand-navy">
            <span className="font-medium">
              {dmFriendship === 'none'
                ? 'Hai bạn chưa kết bạn trên TripMate.'
                : dmFriendship.requestedByUserId === userId
                  ? 'Đã gửi lời mời kết bạn.'
                  : 'Người này đã gửi lời mời kết bạn cho bạn.'}
            </span>
            <div className="flex items-center gap-2">
              {dmFriendError && <span role="alert" className="text-red-700">{dmFriendError}</span>}
              {dmFriendship === 'none' ? (
                <button type="button" disabled={dmFriendBusy} onClick={() => void runDmFriendAction('request')} className="rounded-lg bg-brand-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-teal disabled:opacity-50">Kết bạn</button>
              ) : dmFriendship.requestedByUserId === userId ? (
                <button type="button" disabled={dmFriendBusy} onClick={() => void runDmFriendAction('cancel')} className="rounded-lg border border-brand-border bg-white px-2.5 py-1 text-xs font-semibold text-brand-navy hover:bg-brand-surface disabled:opacity-50">Hủy lời mời</button>
              ) : (
                <>
                  <button type="button" disabled={dmFriendBusy} onClick={() => void runDmFriendAction('accept')} className="rounded-lg bg-brand-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-teal disabled:opacity-50">Chấp nhận</button>
                  <button type="button" disabled={dmFriendBusy} onClick={() => void runDmFriendAction('decline')} className="rounded-lg border border-brand-border bg-white px-2.5 py-1 text-xs font-semibold text-brand-navy hover:bg-brand-surface disabled:opacity-50">Từ chối</button>
                </>
              )}
            </div>
          </div>
        )}
        {chat.error && <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-red-200 bg-red-50 p-3 text-sm text-red-800"><p className="min-w-0 flex-1">{chat.error}</p><button className={control} onClick={() => chat.select(chat.selected!)}>Tải lại tin nhắn</button>{chat.needsSignIn && <Link className="underline" href={`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.messages)}`}>Đăng nhập lại</Link>}</div>}
        {closed && <p className="border-b border-brand-border bg-brand-lightTeal p-3 text-sm">Nhóm đã đóng. Bạn chỉ có thể xem lịch sử.</p>}
        {(!dock || dockView === 'chat') && chat.selected.kind === 'group' && !chat.selected.chatGroup && <GroupHighlights key={`highlights:${chat.selected.key}`} thread={chat.selected} userId={userId} messages={chat.messages} busy={chat.busy} actionError={chat.error} onInteract={chat.interact} onQr={(data, message) => setQr({ data, message })} onEdit={setEditing} onVoters={setVoters} />}
        {pinNotice?.threadKey === chat.selected.key && <p role="status" className="border-b border-brand-border bg-brand-lightTeal px-3 py-2 text-xs text-brand-teal">Đã ghim một tin nhắn.</p>}
        <PinnedMessages key={`pinned:${chat.selected.key}`} thread={chat.selected} revision={actionRevision} jump={id => { nearBottom.current = false; setMessageSearch(''); setJumpTarget('chat-message-' + id); return true; }} />
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={stream} role="log" aria-label="Tin nhắn" aria-live="polite" className={`min-h-0 flex-1 overflow-x-hidden overflow-y-auto ${dock ? 'space-y-1 p-2' : 'space-y-1.5 p-4'}`} onScroll={() => { const el = stream.current; if (el) { nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; setShowScrollBottom(!nearBottom.current && chat.messages.length > 0); } }}>
          {chat.hasOlder && <button className={control} disabled={chat.loadingOlder} onClick={chat.loadOlder}>{chat.loadingOlder ? 'Đang tải…' : 'Tải tin nhắn trước'}</button>}
          {chat.loadingMessages ? (
            <div role="status" className="space-y-3 py-2">
              <span className="sr-only">Đang tải tin nhắn…</span>
              {[false, true, false].map((isRight, slot) => (
                <div key={slot} className={`flex animate-pulse items-end gap-2 ${isRight ? 'justify-end' : 'justify-start'}`}>
                  {!isRight && <span className="size-7 shrink-0 rounded-full bg-white" />}
                  <div className={`h-11 rounded-2xl ${isRight ? 'w-44 bg-brand-navy/15' : 'w-52 bg-white'}`} />
                </div>
              ))}
            </div>
          ) : !chat.messages.length ? (
            <p className="p-5 text-center text-sm text-brand-textSecondary">{chat.error ? 'Chưa tải được lịch sử trò chuyện.' : 'Chưa có tin nhắn. Hãy bắt đầu cuộc trò chuyện.'}</p>
          ) : (
            <>
              {trimmedMsgSearch && matchedMessageIds.length === 0 && (
                <p role="status" className="rounded-xl border border-brand-border bg-white px-3 py-2 text-center text-xs text-brand-textSecondary">
                  Không có tin phù hợp trong các tin đã tải.
                </p>
              )}
              {chat.messages.map((m, index) => {
                const prev = index > 0 ? chat.messages[index - 1] : null;
                const next = index < chat.messages.length - 1 ? chat.messages[index + 1] : null;
                const canClusterWith = (other: typeof m | null) =>
                  !!other &&
                  other.senderUserId === m.senderUserId &&
                  Math.abs(Date.parse(m.createdAtUtc) - Date.parse(other.createdAtUtc)) <= 5 * 60 * 1000 &&
                  !m.content.startsWith('tripmate:') &&
                  !other.content.startsWith('tripmate:');
                const isFirstInCluster = !canClusterWith(prev);
                const isLastInCluster = !canClusterWith(next);
                const showTimeSep =
                  !prev || Math.abs(Date.parse(m.createdAtUtc) - Date.parse(prev.createdAtUtc)) > 20 * 60 * 1000;
                const senderAvatar =
                  'senderAvatarUrl' in m && typeof m.senderAvatarUrl === 'string'
                    ? m.senderAvatarUrl
                    : m.senderUserId === chat.selected?.direct?.otherUserId
                      ? chat.selected.direct.avatarUrl
                      : null;
                return (
                  <div key={m.messageId}>
                    {showTimeSep && (
                      <p className="my-3 text-center text-[11px] font-medium text-brand-textSecondary">
                        {formatMessageSeparatorTime(m.createdAtUtc)}
                      </p>
                    )}
                    <div id={'chat-message-' + String(m.messageId)} tabIndex={-1} className={isFirstInCluster && !showTimeSep && index > 0 ? 'mt-2' : ''}>
                      <MessageCard
                        compact={dock}
                        message={m}
                        threads={chat.threads}
                        revision={actionRevision}
                        loadedDetails={messageDetails[m.messageId] ?? null}
                        loadedReplyDetails={messageDetails[Number(parseReply(m.content)?.id)]}
                        onLoadedReactionsChanged={next => messageActions.updateReactions(m.messageId, next)}
                        isFirstInCluster={isFirstInCluster}
                        isLastInCluster={isLastInCluster}
                        senderAvatarUrl={senderAvatar}
                        searchQuery={trimmedMsgSearch}
                        isActiveSearchMatch={activeSearchMatchId === m.messageId}
                        onManaged={operation => {
                          if (operation === 'recall') messageActions.recall(m.messageId);
                          if (operation === 'pin') setPinNotice({ threadKey: chat.selected!.key });
                          chat.refreshActions();
                          void chat.refresh();
                        }}
                        onReply={() => {
                          setReply({ threadKey: chat.selected!.key, quote: '↪ ' + messageExcerpt(messageDetails[m.messageId]?.content ?? m.content), prefix: 'tripmate:reply:' + m.messageId + '\n' });
                          composerRef.current?.focus();
                        }}
                        jump={id => {
                          if (!chat.messages.some(item => String(item.messageId) === id)) return false;
                          nearBottom.current = false;
                          setMessageSearch('');
                          setJumpTarget('chat-message-' + id);
                          return true;
                        }}
                        thread={chat.selected!}
                        userId={userId}
                        busy={chat.busy}
                        onEdit={setEditing}
                        onVoters={setVoters}
                        onInteract={(message, action, idx) => void chat.interact(message, action, idx)}
                        onQr={(data, message) => setQr({ data, message })}
                      />
                    </div>
                  </div>
                );
              })}
            </>
          )}<div ref={tail} />
        </div>
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => {
              nearBottom.current = true;
              setShowScrollBottom(false);
              tail.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
            }}
            className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1 rounded-full border border-brand-border bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy shadow-md transition hover:bg-brand-lightTeal"
          >
            <span className="material-symbols-outlined !text-[16px]" aria-hidden="true">arrow_downward</span>
            Xuống cuối
          </button>
        )}
        </div>
        {locationError && <p role="alert" className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{locationError}</p>}
        <div className="relative z-30 border-t border-brand-border bg-white px-2 py-1.5">{emojiOpen && <div role="group" aria-label="Chọn biểu tượng cảm xúc" className="absolute bottom-full right-3 z-10 mb-2 w-max rounded-2xl border border-brand-border bg-white p-2 shadow-lg"><div className="mb-1 flex items-center justify-between px-1 text-[11px] font-semibold text-brand-textSecondary"><span>Biểu tượng cảm xúc</span><button type="button" onClick={() => setEmojiOpen(false)} aria-label="Đóng biểu tượng cảm xúc" className="rounded px-1.5 py-0.5 hover:bg-brand-surface">×</button></div><div className="grid grid-cols-6 gap-1">{['😀', '😊', '❤️', '👍', '🎉', '😂', '🙏', '✈️', '🔥', '😍', '👏', '🥳'].map(emoji => <button key={emoji} type="button" className="grid size-9 place-items-center rounded-lg text-lg hover:bg-brand-lightTeal" aria-label={`Chèn ${emoji}`} disabled={chat.draft.length + emoji.length > 4000 || cannotSend || chat.busy} onClick={() => { chat.setDraft(chat.draft + emoji); composerRef.current?.focus(); }}>{emoji}</button>)}</div></div>}{actions && <div className="absolute bottom-full left-3 mb-2 max-h-72 min-w-56 overflow-y-auto rounded-2xl border border-brand-border bg-white p-2 shadow-lg">{role !== 'Staff' && role !== 'Administrator' && <button type="button" className="flex w-full items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal" onClick={() => { setShareThread(chat.selected); setActions(false); }}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">route</span>Chia sẻ lịch trình</button>}{role === 'Traveler' && <button type="button" disabled={locationBusy || cannotSend} className="flex w-full items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal disabled:opacity-50" onClick={sendCurrentLocation}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">my_location</span>{locationBusy ? 'Đang lấy vị trí…' : 'Chia sẻ vị trí trực tiếp'}</button>}{role === 'Traveler' && chat.selected.kind === 'group' && !chat.selected.chatGroup && !closed && chat.selected.group?.hostUserId === userId && <button type="button" className="flex w-full items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal" onClick={() => { setInvitationGroup(chat.selected!.id); setActions(false); }}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">qr_code</span>Mã mời / QR vào nhóm</button>}{role === 'Traveler' && chat.selected.kind === 'group' && !chat.selected.chatGroup && <button type="button" className="flex w-full items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal" onClick={() => { setLocationThread(chat.selected); setActions(false); }}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">location_on</span>Chia sẻ và xem vị trí nhóm</button>}{chat.selected.kind === 'group' && (chat.selected.chatGroup || role === 'Traveler') && <button type="button" className="flex w-full items-center gap-2 rounded-xl border-t border-brand-border p-3 text-left text-sm text-red-700 hover:bg-red-50" onClick={() => { setLeaveRequested(true); setGroupDetailsOpen(true); setActions(false); }}><span className="material-symbols-outlined !text-[18px]" aria-hidden="true">logout</span>Rời nhóm</button>}{chat.selected.kind === 'group' && !chat.selected.chatGroup ? toolMenuItems.map(([value, label]) => <button key={value} className="block w-full rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal disabled:opacity-50" disabled={chat.busy || cannotSend || (value === 'expense' && !chat.members.length)} onClick={() => { setModal(value); setActions(false); }}>{label}</button>) : <><button type="button" className="block w-full rounded-xl p-3 text-left text-sm hover:bg-brand-lightTeal" onClick={() => { setCreateGroupOpen(true); setActions(false); }}>Tạo nhóm mới</button></>}</div>}
          {activeReply && <div className="mb-2 flex items-center gap-2 rounded-xl border-l-2 border-brand-teal bg-brand-lightTeal px-3 py-2 text-sm"><span className="min-w-0 flex-1 truncate">{activeReplyQuote?.trim()}</span><button type="button" className={control} onClick={() => setReply(null)} aria-label="Bỏ trích dẫn">×</button></div>}
          <ChatImageComposer key={`composer:${chat.selected.key}`} thread={chat.selected} disabled={cannotSend || chat.busy || chat.loadingMessages} send={content => chat.send('text', content)} composer={(picker, preview, sendImages, uploadBusy) => (
          <form onSubmit={event => { event.preventDefault(); if (sendImages) void sendImages(); else void sendText(); }} className="flex items-end gap-2">{<button type="button" className={`${composerControl} mb-1`} aria-expanded={actions} aria-label="Thêm tiện ích" disabled={chat.busy || cannotSend} onClick={() => setActions(s => !s)}><span className="material-symbols-outlined !text-[20px] leading-none" aria-hidden="true">add_circle</span></button>}<div className="min-w-0 flex-1 rounded-2xl border border-brand-border bg-brand-surface">{preview}<div className="flex items-end"><label className="block min-w-0 flex-1"><span className="sr-only">Nội dung tin nhắn</span><textarea ref={composerRef} rows={1} className="block h-10 min-h-10 w-full resize-none overflow-x-hidden overflow-y-auto rounded-2xl bg-transparent pl-3 pr-2 py-2 text-sm leading-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" placeholder="Nhập tin nhắn..." maxLength={4000 - (activeReply?.prefix.length ?? 0)} value={chat.draft} disabled={cannotSend} onChange={e => chat.setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!uploadBusy && !chat.busy && !cannotSend && !chat.loadingMessages) { if (sendImages) void sendImages(); else if (chat.draft.trim()) void sendText(); } } }} /></label><button type="button" className="mb-1 grid size-8 place-items-center rounded-full text-brand-teal hover:bg-brand-lightTeal disabled:opacity-40" aria-label="Biểu tượng cảm xúc" aria-expanded={emojiOpen} disabled={cannotSend || chat.busy || chat.loadingMessages} onClick={() => setEmojiOpen(old => !old)}><span className="material-symbols-outlined !text-[20px] leading-none" aria-hidden="true">sentiment_satisfied</span></button>{picker}</div></div><button className={dock ? 'mb-1 grid size-8 shrink-0 place-items-center rounded-full bg-brand-teal text-white transition disabled:opacity-40' : primaryControl} aria-label="Gửi tin nhắn" disabled={(!sendImages && (!chat.draft.trim() || chat.draft.trim().length + (activeReply?.prefix.length ?? 0) > 4000)) || uploadBusy || chat.busy || cannotSend || chat.loadingMessages}><span className="material-symbols-outlined text-xl" aria-hidden="true">{uploadBusy || chat.busy ? 'hourglass_empty' : 'send'}</span></button></form>)} />
        </div>
      </> : <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center"><span className="grid size-20 place-items-center rounded-full bg-brand-lightTeal text-brand-teal"><span className="material-symbols-outlined text-4xl" aria-hidden="true">forum</span></span><h2 className="text-xl font-bold">Kết nối cùng bạn đồng hành</h2><p className="max-w-sm text-sm text-brand-textSecondary">Chọn một cuộc trò chuyện để tiếp tục, hoặc tìm người bạn muốn nhắn tin.</p><button className={primaryControl} onClick={() => setModal('new')}>Bắt đầu trò chuyện</button></div>}
    </ChatPaneTag>
    {dock && !supportOpen && <div className={`pointer-events-auto fixed bottom-[76px] right-2 flex max-h-[round(down,max(56px,calc(100dvh_-_160px)),56px)] snap-y snap-mandatory flex-col overflow-y-auto overflow-x-hidden overscroll-contain px-2 ${dockView === 'chat' ? 'max-sm:hidden' : ''}`} aria-label="Cuộc trò chuyện thu nhỏ">{visibleMinimized.map(thread => <div key={thread.key} className="relative h-14 w-12 shrink-0 snap-start py-1"><button className="grid size-12 shrink-0 place-items-center rounded-full border-2 border-brand-border bg-brand-teal font-bold text-white shadow-lg" aria-label={`Mở lại ${thread.title}`} title={thread.title} onClick={() => openThread(thread)}>{thread.title.trim().slice(0, 1)}{(chat.threads.find(t => t.key === thread.key)?.unread ?? 0) > 0 && <span className="absolute -left-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] leading-4 text-white">{chat.threads.find(t => t.key === thread.key)?.unread}</span>}</button><button className="absolute -right-1 top-0 flex size-5 items-center justify-center rounded-full border border-brand-border bg-white p-0 text-brand-textPrimary" aria-label={`Đóng ô thu nhỏ ${thread.title}`} onClick={() => setMinimized(old => old.filter(t => t.key !== thread.key))}><svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg></button></div>)}</div>}
    {hasDialog && createPortal(<div className="pointer-events-auto">
    {shareThread && <ShareItineraryDialog key={`share:${shareThread.key}`} thread={shareThread} requestIdFor={shareRequestIdFor} onConfirmed={operationId => { pendingShareOperations.current.delete(operationId); }} onClose={() => setShareThread(null)} onShared={() => { if (chat.selected?.key === shareThread.key) chat.select(shareThread); void chat.refresh(); }} />}
    {locationThread && <GroupLocationDialog key={`loc:${locationThread.key}`} thread={locationThread} onClose={() => setLocationThread(null)} />}
    {groupDetailsOpen && chat.selected?.kind === 'group' && <GroupDetailsDialog key={`details:${chat.selected.key}`} thread={chat.selected} startLeaving={leaveRequested} onChanged={() => { void chat.refresh(); }} onClose={() => setGroupDetailsOpen(false)} onLeft={() => {
      const key = chat.selected!.key;
      pendingSearchFocus.current = true;
      chat.forgetThread(key); setMinimized(old => old.filter(thread => thread.key !== key));
      setGroupDetailsOpen(false); setDockView('closed'); setDetail(false); setListOpen(true);
      void chat.refresh();
    }} onLocation={role === 'Traveler' && !chat.selected.chatGroup ? () => { setGroupDetailsOpen(false); setLocationThread(chat.selected); } : undefined} onInvite={() => { setGroupDetailsOpen(false); setInvitationGroup(chat.selected!.id); }} />}
    {joinGroupOpen && <JoinGroupDialog onClose={() => setJoinGroupOpen(false)} onJoined={async (joined, signal) => {
      let cursor: number | undefined;
      for (let count = 0; count < 100; count++) {
        const page = await fetchGroupConversations(cursor, signal);
        if (signal?.aborted) return;
        const group = page.items.find(g => g.groupId === joined.groupId);
        if (group) { openThread(groupThread(group)); void chat.refresh(); return; }
        if (page.nextBeforeGroupId === null) break;
        if (cursor !== undefined && page.nextBeforeGroupId >= cursor) break;
        cursor = page.nextBeforeGroupId;
      }
      throw new Error('Joined conversation is not available yet.');
    }} />}
    {editing && <EditGroupMessageDialog key={`${editing.groupId}:${editing.messageId}`} message={editing} onClose={() => setEditing(null)} onSaved={message => { chat.applyEditedMessage(message); setEditing(null); }} />}
    {voters && <PollVotersDialog key={`${voters.groupId}:${voters.messageId}`} message={voters} onClose={() => setVoters(null)} />}
    {invitationGroup !== null && <GroupInvitationDialog key={invitationGroup} groupId={invitationGroup} onClose={() => setInvitationGroup(null)} />}
    {createGroupOpen && <CreateGroupDialog userId={userId} canCreateTravel={role === 'Traveler'} onClose={() => setCreateGroupOpen(false)} onChatCreated={group => { if (dock && dockView === 'chat' && chat.selected) setMinimized(old => [...old.filter(t => t.key !== chat.selected!.key), chat.selected!].slice(-5)); chat.openChatGroup(group); setMessageSearch(''); setShowSearch(false); setEmojiOpen(false); setActions(false); setDetail(true); setListOpen(false); setDockView('chat'); }} onTravelCreated={group => openThread(groupThread(group))} />}
    {friendsOpen && <FriendsPanel userId={userId} friendshipRevision={chat.friendshipRevision} onChanged={chat.refreshFriendships} onClose={() => setFriendsOpen(false)} onOpen={async (id) => { await chat.openDirect(id); setMessageSearch(''); setShowSearch(false); setEmojiOpen(false); setActions(false); setDetail(true); setListOpen(false); setDockView('chat'); setFriendsOpen(false); }} />}
    {modal === 'new' && <NewConversation onClose={() => setModal(null)} onOpen={async (id, signal) => { await chat.openDirect(id, signal); if (!signal?.aborted) { setMessageSearch(''); setShowSearch(false); setEmojiOpen(false); setActions(false); setDetail(true); setListOpen(false); setDockView('chat'); } }} />}
    {modal === 'poll' && <CreatePollModal onClose={() => setModal(null)} onSubmit={data => finishModal('poll', data.question, data)} apiError={chat.error ?? undefined} />}
    {modal === 'broadcast' && <BroadcastModal onClose={() => setModal(null)} onSubmit={data => finishModal('broadcast', data.title, data)} apiError={chat.error ?? undefined} />}
    {modal === 'expense' && <CreateExpenseModal onClose={() => setModal(null)} currentUserName={name} memberCount={chat.members.length} apiError={chat.error ?? undefined} onSubmit={data => { const sorted = [...chat.members].sort((a, b) => a.memberId - b.memberId); const base = Math.floor(data.totalAmount / sorted.length); const remainder = data.totalAmount % sorted.length; return finishModal('split_bill', data.title, { ...data, participantNames: sorted.map(m => m.displayName), participants: sorted.map((m, i) => ({ userId: m.memberId, displayName: m.displayName, amount: base + (i < remainder ? 1 : 0) })) }); }} />}
    {modal === 'rollcall' && <RollCallDialog onClose={() => setModal(null)} busy={chat.busy} error={chat.error} title={rollTitle} onTitle={setRollTitle} localError={rollError} onLocalError={setRollError} onSubmit={() => finishModal('roll_call', rollTitle, { title: rollTitle.trim(), totalMembers: chat.selected?.group?.memberCount })} />}
    {qr && <VietQrModal data={qr.data} apiError={chat.error ?? undefined} isPaid={chat.messages.some(m => 'paidUserIds' in m && m.messageId === qr.message.messageId && m.paidUserIds.includes(userId))} onClose={() => setQr(null)} onMarkPaid={async () => { await chat.interact(qr.message, 'paid'); }} />}
    </div>, document.body)}
  </div>;
}

function RollCallDialog({ onClose, busy, error, title, onTitle, localError, onLocalError, onSubmit }: { onClose: () => void; busy: boolean; error: string | null | undefined; title: string; onTitle: (v: string) => void; localError: string; onLocalError: (v: string) => void; onSubmit: () => Promise<boolean> }) {
  const ref = useChatDialog(onClose);
  return <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="roll-title" className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form className="w-full max-w-md space-y-4 rounded-3xl bg-white p-5" onSubmit={async e => { e.preventDefault(); if (!title.trim()) { onLocalError('Vui lòng nhập tiêu đề điểm danh.'); return; } if (await onSubmit()) { onClose(); onTitle(''); } }}><h2 id="roll-title" className="text-lg font-bold">Tạo điểm danh</h2><label className="block">Tiêu đề<input className="mt-2 w-full rounded-xl border border-brand-border p-3" maxLength={200} value={title} onChange={e => { onTitle(e.target.value); onLocalError(''); }} /></label>{(localError || error) && <p role="alert" className="text-sm text-red-700">{localError || error}</p>}<div className="flex justify-end gap-2"><button type="button" className={control} onClick={onClose}>Hủy</button><button className={control} disabled={busy}>Tạo điểm danh</button></div></form></div>;
}

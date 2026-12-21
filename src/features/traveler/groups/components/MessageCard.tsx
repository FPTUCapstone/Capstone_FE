'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { chatRequest } from '../services/travelGroupApi';
import { ManageMessage, MessageReactions, ReplyPreview, parseReply, messageActionPath, type Details, type Reactions } from './MessageActions';
import { ChatImage, chatImageIds } from './ChatImage';
import { itineraryShareId } from '../services/itinerarySharesApi';
import { locationShareId } from '../services/locationSharesApi';
import { ItinerarySnapshotCard } from './ItinerarySnapshotCard';
import { LocationSnapshotCard } from './LocationSnapshotCard';
import type { GroupMessageApiDto } from '../services/travelGroupApi';
import type { SplitBillData } from '../types/groupChatTypes';
import type { Message, Thread } from './useMessenger';

export function metadataOf(message: Message): Record<string, unknown> | null {
  if (!('metadataJson' in message) || !message.metadataJson) return null;
  try { const data: unknown = JSON.parse(message.metadataJson); return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null; }
  catch { return null; }
}
const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const label = (v: unknown, fallback = '') => typeof v === 'string' ? v : fallback;
export function avatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
function safeAvatarSrc(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}
function highlightMatches(text: string, query: string, isActive: boolean) {
  const q = query.trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let index = lower.indexOf(qLower, cursor);
  let key = 0;
  while (index !== -1) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(
      <mark
        key={key++}
        className={isActive ? 'rounded bg-amber-300 px-0.5 text-brand-navy' : 'rounded bg-amber-100 px-0.5 text-brand-navy'}
      >
        {text.slice(index, index + q.length)}
      </mark>,
    );
    cursor = index + q.length;
    index = lower.indexOf(qLower, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts.length ? parts : text;
}
function clusterRadiusClass(self: boolean, first: boolean, last: boolean): string {
  if (first && last) return 'rounded-2xl';
  if (self) {
    if (first) return 'rounded-2xl rounded-br-md';
    if (last) return 'rounded-2xl rounded-tr-md';
    return 'rounded-2xl rounded-r-md';
  }
  if (first) return 'rounded-2xl rounded-bl-md';
  if (last) return 'rounded-2xl rounded-tl-md';
  return 'rounded-2xl rounded-l-md';
}
export function messageTime(value: string) { return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date(value)); }
export function MessageCard({
  message: m,
  thread,
  userId,
  busy,
  onInteract,
  onQr,
  onEdit,
  onVoters,
  compact = false,
  jump,
  threads,
  onManaged,
  onReply,
  revision = 0,
  loadedDetails,
  loadedReplyDetails,
  onLoadedReactionsChanged,
  isFirstInCluster = true,
  isLastInCluster = true,
  senderAvatarUrl,
  searchQuery = '',
  isActiveSearchMatch = false,
}: {
  message: Message; thread: Thread; userId: number; busy: boolean; compact?: boolean; jump?: (id: string) => boolean; threads?: Thread[]; onManaged?: (operation: string) => void; onReply?: () => void; revision?: number; loadedDetails?: Details | null; loadedReplyDetails?: Details; onLoadedReactionsChanged?: (next: Reactions) => void;
  isFirstInCluster?: boolean; isLastInCluster?: boolean; senderAvatarUrl?: string | null; searchQuery?: string; isActiveSearchMatch?: boolean;
  onInteract: (message: GroupMessageApiDto, action: 'read' | 'present' | 'paid' | 'vote', option?: number) => void;
  onQr: (data: SplitBillData, message: GroupMessageApiDto) => void;
  onEdit?: (message: GroupMessageApiDto) => void;
  onVoters?: (message: GroupMessageApiDto) => void;
}) {
  const [timePosition, setTimePosition] = useState<{ left: number; top: number } | null>(null);
  const [timeExpanded, setTimeExpanded] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => {
    if (!timePosition) return;
    const hide = () => setTimePosition(null);
    window.addEventListener('scroll', hide, true); window.addEventListener('resize', hide);
    return () => { window.removeEventListener('scroll', hide, true); window.removeEventListener('resize', hide); };
  }, [timePosition]);
  const showTime = (element: HTMLElement) => {
    if (!compact) return;
    const box = element.getBoundingClientRect();
    const logTop = element.closest('[role="log"]')?.getBoundingClientRect().top ?? 0;
    const top = box.top - 30 >= Math.max(8, logTop) ? box.top - 30 : box.bottom + 4;
    setTimePosition({ left: Math.max(8, Math.min(box.left, window.innerWidth - 160)), top: Math.min(top, window.innerHeight - 32) });
  };
  const [fetched, setDetails] = useState<Details | null>(null);
  const details = m.recalled ? { senderName: m.senderName, content: m.content, recalled: true, edited: false, pinned: false, reactions: { counts: {}, mine: null } } : loadedDetails === undefined ? fetched : loadedDetails;
  const actionUrl = messageActionPath(thread, m.messageId);
  useEffect(() => {
    if (loadedDetails !== undefined || m.recalled) return;
    const abort = new AbortController();
    chatRequest<Details>(actionUrl, 'GET', undefined, abort.signal).then(result => { if (!abort.signal.aborted) setDetails(result); }).catch(() => {});
    return () => abort.abort();
  }, [actionUrl, revision, loadedDetails, m.recalled]);

  const self = m.senderUserId === userId;
  const group = 'groupId' in m ? m : null;
  const data = metadataOf(m);
  const button = 'rounded-xl border border-brand-border bg-white px-3 py-2 text-sm font-semibold text-brand-navy focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60';
  let card;
  const reply = parseReply(m.content);
  const sharedItinerary = (!group || group.messageType === 'text') ? itineraryShareId(m.content) : null;
  const sharedLocation = (!group || group.messageType === 'text') ? locationShareId(m.content) : null;
  const imageIds = chatImageIds(m.content);
  if (imageIds.length) {
    card = <div className={imageIds.length > 1 ? "grid grid-cols-2 gap-2" : ""}>{imageIds.map(id => <ChatImage key={id} thread={thread} id={id} />)}</div>;
  } else if (sharedItinerary) {
    card = <ItinerarySnapshotCard key={sharedItinerary} shareId={sharedItinerary} />;
  } else if (sharedLocation) {
    card = <LocationSnapshotCard key={sharedLocation} shareId={sharedLocation} thread={thread} fallbackSenderName={m.senderName} timeLabel={messageTime(m.createdAtUtc)} />;
  } else if (group?.messageType === 'poll' && data && Array.isArray(data.options) && data.options.length >= 2 && data.options.every(o => o && typeof o === 'object' && typeof o.text === 'string')) {
    const options = data.options as { text: string }[];
    const total = Object.values(group.pollVoteCounts).reduce((sum, n) => sum + n, 0);
    card = <div className="space-y-3"><h3 className="font-bold">{label(data.question, m.content)}</h3>{options.map((o, index) => <button key={index} type="button" className={`${button} block w-full text-left ${group.myPollVoteOption === index ? 'ring-2 ring-brand-teal' : ''}`} disabled={busy || thread.group?.status !== 'Active'} aria-pressed={group.myPollVoteOption === index} onClick={() => onInteract(group, 'vote', group.myPollVoteOption === index ? -1 : index)}>{o.text}<span className="ml-2 text-xs text-brand-textSecondary">{group.pollVoteCounts[index] ?? 0} phiếu ({total ? Math.round((group.pollVoteCounts[index] ?? 0) * 100 / total) : 0}%)</span></button>)}<p className="text-xs text-brand-textSecondary">{total} phiếu · Bấm lại lựa chọn của bạn để hủy phiếu.</p></div>;
  } else if (group?.messageType === 'broadcast' && data) {
    card = <div className="space-y-3"><p className="text-xs font-bold uppercase">Thông báo nhóm</p><h3 className="font-bold">{label(data.title, m.content)}</h3>{label(data.content, m.content).trim() !== label(data.title, m.content).trim() && <p className="whitespace-pre-wrap break-words">{label(data.content, m.content)}</p>}<button className={button} disabled={busy || group.isReadByMe || thread.group?.status !== 'Active'} onClick={() => onInteract(group, 'read')}>{group.isReadByMe ? 'Đã xác nhận đã đọc' : 'Tôi đã đọc và hiểu'}</button><p className="text-xs">{group.readByCount} người đã xác nhận</p></div>;
  } else if (group?.messageType === 'roll_call' && data) {
    card = <div className="space-y-3"><p className="text-xs font-bold uppercase">Điểm danh nhóm</p><h3 className="font-bold">{label(data.title, m.content)}</h3>{typeof data.deadlineTime === 'string' && <p>{data.deadlineTime}</p>}<button className={button} disabled={busy || group.isPresentByMe || thread.group?.status !== 'Active'} onClick={() => onInteract(group, 'present')}>{group.isPresentByMe ? 'Đã có mặt' : 'Xác nhận có mặt'}</button><p className="text-xs">{group.presentCount}/{thread.group?.memberCount} thành viên có mặt</p></div>;
  } else if (group?.messageType === 'split_bill' && data) {
    const rows = Array.isArray(data.participants) ? data.participants : [];
    const participants = rows.filter((p): p is { userId: number; displayName: string; amount: number } => !!p && typeof p === 'object'
      && Number.isSafeInteger(p.userId) && p.userId > 0 && Number.isSafeInteger(p.amount) && p.amount >= 0 && typeof p.displayName === 'string');
    const share = participants.find(p => p.userId === userId);
    const total = Number(data.totalAmount);
    const valid = Number.isSafeInteger(total) && total > 0 && participants.length > 0 && participants.length === rows.length
      && participants.every(p => Number.isSafeInteger(p.userId) && p.userId > 0 && Number.isSafeInteger(p.amount) && p.amount >= 0 && typeof p.displayName === 'string')
      && new Set(participants.map(p => p.userId)).size === participants.length && participants.reduce((sum, p) => sum + p.amount, 0) === total
      && typeof data.payerBankAccount === 'string' && /^\d{6,30}$/.test(data.payerBankAccount)
      && typeof data.payerBankName === 'string' && typeof data.payerName === 'string';
    const paid = group.paidUserIds.includes(userId);
    card = <div className="space-y-3"><p className="text-xs font-bold uppercase">Chia tiền chuyến đi</p><h3 className="font-bold">{label(data.title, m.content)}</h3>{Number.isFinite(total) && <p>Tổng: {money(total)}</p>}{valid && share ? <><p>Phần của bạn: <strong>{money(share.amount)}</strong></p><button className={button} disabled={busy || paid || share.amount === 0 || thread.group?.status !== 'Active'} onClick={() => onQr({ title: label(data.title, m.content), payerName: label(data.payerName), payerBankName: label(data.payerBankName), payerBankAccount: label(data.payerBankAccount), totalAmount: total, perPersonAmount: share.amount, participantNames: participants.map(p => p.displayName), paidUserIds: group.paidUserIds }, group)}>{paid ? 'Bạn đã đánh dấu chuyển tiền' : 'Quét VietQR chuyển tiền'}</button></> : <p className="text-sm text-brand-textSecondary">Không có phần chia hợp lệ cho bạn. Hãy liên hệ người lập khoản chi.</p>}<p className="text-xs">{group.paidUserIds.length} người đã đánh dấu chuyển tiền. Đây là xác nhận của thành viên, không phải xác minh từ ngân hàng.</p></div>;
  }
  const canManage = details && !details.recalled && !thread.isClosed && thread.group?.status !== 'Closed' && threads && onManaged;
  const resolvedAvatar = safeAvatarSrc(senderAvatarUrl);
  const showAvatar = !self && isLastInCluster;
  const radiusClass = card ? 'rounded-2xl' : clusterRadiusClass(self, isFirstInCluster, isLastInCluster);
  const surfaceClass = details?.recalled
    ? 'border border-dashed border-brand-border bg-brand-surface/70 italic text-brand-textSecondary'
    : card
      ? 'w-full border border-brand-border bg-white text-brand-textPrimary'
      : self
        ? 'bg-brand-navy text-white'
        : 'border border-brand-border bg-white text-brand-textPrimary';
  const showFooterTime = !compact && (timeExpanded || isLastInCluster);
  const timeStatus = `${messageTime(m.createdAtUtc)}${self && !group ? ('isReadByOther' in m && m.isReadByOther ? ' · Đã đọc' : ' · Đã gửi') : ''}`;

  return <article onMouseEnter={event => showTime(event.currentTarget)} onMouseLeave={() => setTimePosition(null)} onFocus={event => showTime(event.currentTarget)} onBlur={() => setTimePosition(null)} data-message-id={m.messageId} className={`group flex items-end gap-2 ${canManage ? (self ? 'pl-16 pr-4' : 'pl-3 pr-16') : 'px-4'} ${self ? 'justify-end' : 'justify-start'}`}>
    {!self && (
      <div className="mb-0.5 flex size-7 shrink-0 items-center justify-center">
        {showAvatar ? (
          resolvedAvatar && !avatarFailed ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={resolvedAvatar}
              alt={m.senderName}
              onError={() => setAvatarFailed(true)}
              className="size-7 rounded-full border border-brand-border object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-7 place-items-center rounded-full bg-brand-lightTeal text-[11px] font-bold text-brand-navy"
            >
              {avatarInitials(m.senderName)}
            </span>
          )
        ) : null}
      </div>
    )}
    <div className={`flex min-w-0 max-w-[85%] flex-col ${self ? 'items-end' : 'items-start'} ${card ? 'w-full' : ''} ${compact ? '' : 'sm:max-w-[75%]'}`}>
      {!details?.recalled && reply && <ReplyPreview thread={thread} id={reply.id} jump={jump} own={self} revision={revision} loadedDetail={loadedReplyDetails} />}
      <div
        tabIndex={compact ? 0 : undefined}
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest('button,a,input,textarea')) {
            setTimeExpanded((prev) => !prev);
          }
        }}
        className={`relative min-w-0 max-w-full ${radiusClass} text-sm ${compact ? 'px-3 py-2 leading-5' : 'px-4 py-2.5 shadow-sm'} ${surfaceClass} ${isActiveSearchMatch ? 'ring-2 ring-amber-400' : ''}`}
      >
      {(!compact || group) && isFirstInCluster && <p className={`mb-0.5 font-medium ${compact ? 'text-[10px] leading-4' : 'text-xs'} ${self && !card && !details?.recalled ? 'text-white/80' : 'text-brand-textSecondary'}`}>{m.senderName}{thread.group?.hostUserId === m.senderUserId ? ' · Trưởng nhóm' : ''}</p>}
      {details?.recalled || details?.edited ? (
        <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          {highlightMatches(details.content, searchQuery, isActiveSearchMatch)}
          {details.edited && <small className={`ml-2 text-[10px] ${self && !details.recalled ? 'text-white/75' : 'text-brand-textSecondary'}`}>(Đã chỉnh sửa)</small>}
        </p>
      ) : (
        card ?? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{highlightMatches(reply?.body ?? m.content, searchQuery, isActiveSearchMatch)}</p>
      )}
      {!details?.recalled && (
        <MessageReactions
          side={self ? 'left' : 'right'}
          thread={thread}
          id={m.messageId}
          disabled={thread.isClosed === true || thread.group?.status === 'Closed'}
          initialReactions={details ? details.reactions : null}
          onReactionsChanged={(next) => {
            if (onLoadedReactionsChanged) onLoadedReactionsChanged(next);
            else setDetails(prev => prev ? { ...prev, reactions: next } : prev);
          }}
        />
      )}
      {canManage && <ManageMessage side={self ? 'left' : 'right'} thread={thread} id={m.messageId} details={details} own={self} threads={threads} refresh={onManaged} onReply={onReply} />}
      {!details?.recalled && group && card && <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-brand-teal">
        {group.messageType === 'poll' && onVoters && <button type="button" className="min-h-8 underline underline-offset-2" onClick={() => onVoters(group)}>Xem người bình chọn</button>}
        {self && onEdit && thread.group?.status === 'Active' && ['poll', 'broadcast', 'split_bill'].includes(group.messageType) && <button type="button" className="min-h-8 underline underline-offset-2 disabled:opacity-50" disabled={busy} onClick={() => onEdit(group)}>Chỉnh sửa</button>}
      </div>}
      <p className={`${showFooterTime ? 'mt-1.5 text-right text-[11px]' : 'sr-only'} ${showFooterTime ? (self && !card && !details?.recalled ? 'text-white/75' : 'text-brand-textSecondary') : ''}`}><time dateTime={m.createdAtUtc}>{messageTime(m.createdAtUtc)}</time>{self && !group ? ('isReadByOther' in m && m.isReadByOther ? ' · Đã đọc' : ' · Đã gửi') : ''}</p>
    </div>
    </div>
    {compact && timePosition && createPortal(<div aria-hidden="true" className="pointer-events-none fixed z-[100] whitespace-nowrap rounded-md bg-brand-navy px-2 py-1 text-[11px] leading-4 text-white shadow-sm" style={timePosition}>{timeStatus}</div>, document.body)}
  </article>;
}

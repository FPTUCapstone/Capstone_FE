'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { chatRequest } from '../services/travelGroupApi';
import { chatImageIds, chatImageEndpoint, uploadChatImage, chatImageContent } from './ChatImage';
import { openDirectConversation, sendDirectMessage } from '../services/directChatApi';
import { sendChatGroupMessage } from '../services/chatGroupApi';
import { postGroupMessage } from '../services/travelGroupApi';
import type { Message, Thread } from './useMessenger';

const choices = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏', '🎉', '😍', '🤝', '💯'];
import { parseReply } from '../services/locationSharesApi';
export { parseReply };
export function messageExcerpt(content: string) {
  return chatImageIds(content).length ? 'Ảnh' : (parseReply(content)?.body ?? content).trim().slice(0, 140);
}

import { fetchFriendships, type Friendship } from '../services/friendshipsApi';

export type Reactions = { counts: Record<string, number>; mine: string | null };
export type Details = { senderName: string; content: string; reactions: Reactions; recalled: boolean; edited: boolean; pinned: boolean };
export const messageActionPath = (thread: Thread, id: string | number) => chatImageEndpoint(thread) + '/actions/' + id;

const NO_DETAILS: Record<number, Details> = {};

export function useLoadedMessageActions(thread: Thread | null, messages: Message[], revision: number) {
  const url = thread ? chatImageEndpoint(thread) + '/actions/batch' : '';
  const ids = messages.map(message => message.messageId).join(',');
  const [state, setState] = useState<{ url: string; details: Record<number, Details> }>({ url: '', details: {} });

  useEffect(() => {
    if (!url || !ids) return;
    const controller = new AbortController();
    const allIds = ids.split(',');
    const requests = [];
    for (let i = 0; i < allIds.length; i += 100) {
      const params = new URLSearchParams();
      for (const id of allIds.slice(i, i + 100)) params.append('messageIds', id);
      requests.push(chatRequest<Record<number, Details>>(url + '?' + params, 'GET', undefined, controller.signal));
    }
    void Promise.all(requests).then(rows => {
      if (!controller.signal.aborted && rows.every(row => row && typeof row === 'object' && !Array.isArray(row))) {
        setState({ url, details: Object.assign({}, ...rows) });
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [url, ids, revision]);

  const updateReactions = (id: number, reactions: Reactions) => {
    setState(old => old.url === url && old.details[id]
      ? { url, details: { ...old.details, [id]: { ...old.details[id], reactions } } } : old);
  };
  const recall = (id: number) => {
    setState(old => old.url === url && old.details[id]
      ? { url, details: { ...old.details, [id]: { ...old.details[id], content: 'Tin nhắn đã được thu hồi', recalled: true, pinned: false } } } : old);
  };
  return { details: state.url === url ? state.details : NO_DETAILS, updateReactions, recall };
}

export function ReplyPreview({ thread, id, jump, own, revision, loadedDetail }: { thread: Thread; id: string; jump?: (id: string) => boolean; own: boolean; revision: number; loadedDetail?: Details }) {
  const [fetched, setDetail] = useState<Details | null>(null);
  const detail = loadedDetail ?? fetched;
  const actionUrl = messageActionPath(thread, id);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (loadedDetail) return;
    const abort = new AbortController();
    chatRequest<Details>(actionUrl, 'GET', undefined, abort.signal).then(result => { if (!abort.signal.aborted) setDetail(result); }).catch(() => {});
    return () => abort.abort();
  }, [actionUrl, revision, loadedDetail]);
  return <div className={`mb-0.5 min-w-0 max-w-full text-xs text-brand-textSecondary ${own ? 'text-right' : 'text-left'}`}>
    <button type="button" className={`flex max-w-full flex-col ${own ? 'items-end' : 'items-start'}`} onClick={() => { if (!jump?.(id)) setOpened(!opened); }}>
      <span className="flex max-w-full items-center gap-1"><span className="material-symbols-outlined text-sm" aria-hidden="true">reply</span><span className="truncate">{detail?.senderName ? (own ? 'Bạn đã trả lời ' : 'Trả lời ') + detail.senderName : 'Tin nhắn gốc'}</span></span>
      <span className="block max-w-full truncate rounded-2xl bg-brand-lightTeal px-3 py-1.5 text-brand-textPrimary">{detail ? messageExcerpt(detail.content) : 'Xem trích dẫn'}</span>
    </button>
    {opened && <p className="mt-1 whitespace-pre-wrap break-words text-xs">{detail ? messageExcerpt(detail.content) : 'Không tải được tin nhắn gốc.'}</p>}
  </div>;
}

export function MessageReactions({
  thread,
  id,
  disabled,
  side,
  initialReactions,
  onReactionsChanged,
}: {
  thread: Thread;
  id: number;
  disabled: boolean;
  side: 'left' | 'right';
  initialReactions?: Reactions | null;
  onReactionsChanged?: (next: Reactions) => void;
}) {
  const [fetched, setFetched] = useState<Reactions>({ counts: {}, mine: null });
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const open = position !== null;
  const close = () => setPosition(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = messageActionPath(thread, id);
  useEffect(() => {
    if (initialReactions !== undefined) return;
    const abort = new AbortController();
    chatRequest<Details>(url, 'GET', undefined, abort.signal).then(result => setFetched(result.reactions)).catch(() => {});
    return () => abort.abort();
  }, [url, initialReactions]);
  useEffect(() => {
    if (!position) return;
    const dismiss = () => setPosition(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => { window.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss); };
  }, [position]);
  const value = initialReactions ?? fetched;
  const react = async (emoji: string) => {
    setBusy(true); setFailed(false);
    try {
      const next = await chatRequest<Reactions>(url + '/reaction', 'PUT', { emoji: value.mine === emoji ? null : emoji });
      setFetched(next);
      onReactionsChanged?.(next);
      close();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <>
    {!!Object.keys(value.counts).length && <div className="absolute -bottom-2 left-1 z-10 flex gap-1 rounded-full bg-brand-lightTeal px-1.5 py-0.5 text-[11px] text-brand-teal shadow-sm">
      {Object.entries(value.counts).map(([emoji, count]) => <button key={emoji} type="button" aria-pressed={emoji === value.mine} disabled={disabled || busy} onClick={() => void react(emoji)}>{emoji} {count}</button>)}
    </div>}
    {!disabled && <button type="button" aria-expanded={open} data-open={open} onClick={event => {
      if (open) { close(); return; }
      const rect = event.currentTarget.getBoundingClientRect();
      const log = event.currentTarget.closest('[role="log"]')?.getBoundingClientRect();
      const height = 120;
      const top = rect.top - height >= Math.max(8, log?.top ?? 8) ? rect.top - height : rect.bottom + 4;
      setPosition({ top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
        left: Math.max(8, Math.min(side === 'left' ? rect.right - 208 : rect.left, window.innerWidth - 216)) });
    }} className="absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-brand-teal opacity-0 transition-opacity hover:bg-brand-lightTeal group-hover:opacity-100 group-focus-within:opacity-100 data-[open=true]:opacity-100 data-[side=left]:right-full data-[side=right]:left-full" data-side={side} aria-label="Thả cảm xúc"><span className="material-symbols-outlined text-base" aria-hidden="true">add_reaction</span></button>}
    {position && createPortal(<>
      <button type="button" tabIndex={-1} aria-label="Đóng bảng cảm xúc" className="fixed inset-0 z-40 cursor-default" onClick={close} />
      <div style={position} onKeyDown={event => { if (event.key === 'Escape') close(); }} className="fixed z-50 flex w-52 flex-wrap rounded-xl border border-brand-border bg-white p-1 text-brand-teal shadow-md">
      {choices.map(emoji => <button key={emoji} type="button" aria-label={'Thả cảm xúc ' + emoji} aria-pressed={emoji === value.mine} disabled={busy} onClick={() => void react(emoji)} className="rounded-lg px-2 py-1 hover:bg-brand-lightTeal">{emoji}</button>)}
      {failed && <span role="alert">Không lưu được cảm xúc.</span>}
    </div></>, document.body)}
  </>;
}
export function ManageMessage({ thread, id, details, own, side, threads, refresh, onReply }: {
  thread: Thread; id: number; details: Details; own: boolean; side: 'left' | 'right';
  threads: Thread[]; refresh: (operation: string) => void; onReply?: () => void;
}) {
  const [mode, setMode] = useState<'menu' | 'edit' | 'recall' | 'forward' | null>(null);
  const [draft, setDraft] = useState('');
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0 });
  const [target, setTarget] = useState('');
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [friendsError, setFriendsError] = useState(false);
  useEffect(() => {
    if (mode !== 'forward') return;
    const abort = new AbortController();
    fetchFriendships(abort.signal).then(rows => {
      if (!abort.signal.aborted) setFriends(rows);
    }).catch(() => {
      if (!abort.signal.aborted) setFriendsError(true);
    });
    return () => abort.abort();
  }, [mode]);
  const destinations = threads.filter(item => item.key !== thread.key && !item.isClosed && item.group?.status !== 'Closed'
    && (!thread.direct || item.direct?.otherUserId !== thread.direct.otherUserId));
  const extraFriends = friends.filter(friend => friend.status === 'Accepted' && friend.userId !== thread.direct?.otherUserId
    && !destinations.some(item => item.direct?.otherUserId === friend.userId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const images = chatImageIds(details.content);
  const editable = !details.content.startsWith('tripmate:');
  const run = async (operation: string) => {
    setBusy(true); setError('');
    try {
      if (operation === 'forward') {
        let destination = destinations.find(item => item.key === target);
        const friend = extraFriends.find(item => 'friend:' + item.userId === target);
        if (!destination && friend) {
          const direct = await openDirectConversation(friend.userId);
          destination = { key: 'direct:' + direct.conversationId, kind: 'direct', id: direct.conversationId,
            title: direct.displayName, preview: direct.lastMessage, updatedAt: direct.lastMessageAtUtc, unread: direct.unreadCount, direct };
        }
        if (!destination) return;
        let content = parseReply(details.content)?.body ?? details.content;
        if (images.length) {
          const files = await Promise.all(images.map(async imageId => {
            const blob = await chatRequest<Blob>(chatImageEndpoint(thread) + '/' + imageId, 'GET', undefined, undefined, undefined, 'blob');
            return new File([blob], imageId, { type: blob.type });
          }));
          content = chatImageContent(await uploadChatImage(destination, files));
        }
        if (!content) return;
        const nonce = crypto.randomUUID();
        if (destination.kind === 'direct') await sendDirectMessage(destination.id, content, nonce);
        else if (destination.chatGroup) await sendChatGroupMessage(destination.id, content, nonce);
        else await postGroupMessage(destination.id, { messageType: 'text', content, clientMessageId: nonce });
      } else {
        await chatRequest(messageActionPath(thread, id), 'PUT', { operation, content: operation === 'edit' ? draft.trim() : null });
      }
      refresh(operation); setMode(null);
    } catch { setError('Không thực hiện được thao tác. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  };
  const button = 'rounded-lg px-2 py-1 text-brand-teal hover:bg-brand-lightTeal disabled:opacity-50';
  return <>
    <button type="button" aria-label="Quản lý tin nhắn" data-open={mode === 'menu'} className="absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-brand-teal opacity-0 transition-opacity hover:bg-brand-lightTeal group-hover:opacity-100 group-focus-within:opacity-100 data-[open=true]:opacity-100 data-[side=left]:right-[calc(100%+2rem)] data-[side=right]:left-[calc(100%+2rem)]" data-side={side} aria-expanded={mode === 'menu'} onClick={event => {
      const anchor = event.currentTarget.getBoundingClientRect();
      setMenuPosition({
        left: Math.max(8, Math.min(window.innerWidth - 152, side === 'left' ? anchor.right - 144 : anchor.left)),
        top: Math.max(8, Math.min(anchor.bottom + 4, window.innerHeight - 208)),
      });
      setMode(mode === 'menu' ? null : 'menu');
      setError('');
    }}>
      <span className="material-symbols-outlined text-base" aria-hidden="true">more_horiz</span>
    </button>
    {mode === 'menu' && createPortal(<>
      <button type="button" tabIndex={-1} aria-label="Đóng menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setMode(null)} />
      <div onKeyDown={event => { if (event.key === 'Escape') setMode(null); }} style={menuPosition} className="fixed z-50 flex w-36 flex-col rounded-xl border border-brand-border bg-white p-1 text-left shadow-lg [&>button]:text-left">
        {onReply && <button className={button} onClick={() => { setMode(null); onReply(); }}>Trả lời</button>}
        {own && editable && <button className={button} onClick={() => { setDraft(details.content); setMode('edit'); }}>Sửa tin</button>}
        {own && <button className={button} onClick={() => setMode('recall')}>Thu hồi</button>}
        <button className={button} disabled={busy} onClick={() => void run(details.pinned ? 'unpin' : 'pin')}>{details.pinned ? 'Bỏ ghim' : 'Ghim tin'}</button>
        {(editable || images.length > 0 || Boolean(parseReply(details.content))) && <button className={button} onClick={() => { setTarget(''); setFriendsError(false); setMode('forward'); }}>Chuyển tiếp</button>}
        {error && <p role="alert" className="p-2 text-xs">{error}</p>}
      </div>
    </>, document.body)}
    {mode && mode !== 'menu' && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onClose={() => setMode(null)} className="m-auto w-[min(24rem,90vw)] rounded-xl border border-brand-border bg-white p-4 text-brand-textPrimary backdrop:bg-black/40">
      {mode === 'edit' && <><label className="block">Sửa tin nhắn<textarea className="mt-2 w-full rounded-lg border p-2" maxLength={4000} value={draft} onChange={event => setDraft(event.target.value)} /></label><button className={button} disabled={busy || !draft.trim()} onClick={() => void run('edit')}>Lưu</button></>}
      {mode === 'recall' && <><p>Thu hồi tin nhắn này trong cuộc trò chuyện?</p><button className={button} disabled={busy} onClick={() => void run('recall')}>Xác nhận thu hồi</button></>}
      {mode === 'forward' && <>
        <h3 className="font-semibold">Chuyển tiếp đến</h3>
        <div className="my-2 max-h-64 overflow-y-auto" aria-label="Người nhận">
          {destinations.map(item => <button type="button" key={item.key} aria-pressed={target === item.key} className={button + ' block w-full text-left aria-pressed:bg-brand-lightTeal'} onClick={() => setTarget(item.key)}>{item.title}</button>)}
          {extraFriends.map(friend => <button type="button" key={friend.userId} aria-pressed={target === 'friend:' + friend.userId} className={button + ' block w-full text-left aria-pressed:bg-brand-lightTeal'} onClick={() => setTarget('friend:' + friend.userId)}>{friend.displayName}</button>)}
          {!destinations.length && !extraFriends.length && <p className="p-2 text-sm">Chưa có người nhận phù hợp.</p>}
        </div>
        {friendsError && <p className="text-xs">Không tải được danh sách bạn bè.</p>}
        <button className={button} disabled={busy || !target} onClick={() => void run('forward')}>Gửi</button>
      </>}
      {error && <p role="alert">{error}</p>}
      <button className={button} disabled={busy} onClick={() => setMode(null)}>Đóng</button>
    </dialog>}
  </>;
}

export function PinnedMessages({ thread, revision, jump }: { thread: Thread; revision: number; jump: (id: string) => boolean }) {
  const [messages, setMessages] = useState<{ id: number; content: string; senderName: string }[]>([]);
  const url = chatImageEndpoint(thread) + '/actions/pinned';
  useEffect(() => {
    const abort = new AbortController();
    chatRequest<typeof messages>(url, 'GET', undefined, abort.signal).then(result => { if (!abort.signal.aborted) setMessages(Array.isArray(result) ? result : []); }).catch(() => {});
    return () => abort.abort();
  }, [url, revision]);
  if (!messages.length) return null;
  return <details className="border-b border-brand-border bg-brand-lightTeal px-3 py-2 text-sm">
    <summary>Tin đã ghim ({messages.length})</summary>
    {messages.map(message => <button key={message.id} type="button" className="block max-w-full truncate py-1 text-left" onClick={() => jump(String(message.id))}>{message.senderName}: {messageExcerpt(message.content)}</button>)}
  </details>;
}
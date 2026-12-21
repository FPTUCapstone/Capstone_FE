'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AuthStorage } from '@/features/auth/session/authSession';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { ActionButton } from '@/components/ui/ActionButton';
import {
  sendSupportMessage, safeSourcePath, SupportChatError, isChatContext,
  type ChatAction, type ChatContext, type ChatMessage, type ChatRequest, type ChatSource,
} from './services/supportChatService';
import { SUPPORT_CHAT_OPEN_EVENT, type SupportChatOpenDetail } from './supportChatEvents';
import { SupportChatAnswer } from './SupportChatAnswer';

type DisplayMessage = ChatMessage & { sources?: ChatSource[]; actions?: ChatAction[] };

const TRAVELER_STARTER_PROMPTS = [
  { label: '📸 Địa điểm đẹp ở Đà Nẵng', prompt: 'Gợi ý giúp mình vài địa điểm check-in đẹp ở Đà Nẵng' },
  { label: '🗺️ Tour nổi bật', prompt: 'Tìm giúp mình các tour nổi bật hiện nay' },
] as const;

const OPERATOR_STARTER_PROMPTS = [
  { label: '📋 Đơn đặt tour', prompt: 'Hướng dẫn kiểm tra và xác nhận đơn đặt tour' },
  { label: '💳 Hoàn tiền & đối soát', prompt: 'Quy trình xử lý yêu cầu hoàn tiền cho khách như thế nào?' },
] as const;

function ActionImageThumbnail({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]" aria-hidden="true">
        <span className="material-symbols-outlined text-[20px]">image</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-14 w-16 shrink-0 rounded-lg border border-[#DCE2DD] bg-[#E8F0EA] object-cover"
    />
  );
}

function FeaturedActionImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="relative block h-32 w-full overflow-hidden bg-[#E8F0EA]">
      {failed ? (
        <span className="flex h-full w-full items-center justify-center text-[#174B4A]" aria-hidden="true">
          <span className="material-symbols-outlined text-[28px]">image</span>
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} onError={() => setFailed(true)} className="h-full w-full object-cover" />
      )}
      <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10.5px] font-bold text-[#174B4A] backdrop-blur-xs">
        Địa điểm
      </span>
    </span>
  );
}

type CardActionRow =
  | { kind: 'single'; action: ChatAction }
  | {
      kind: 'paired';
      select: Extract<ChatAction, { type: 'selectContext' }>;
      navigate: Extract<ChatAction, { type: 'navigate' }>;
    };

function expectedNavigateUrl(action: Extract<ChatAction, { type: 'selectContext' }>): string | null {
  const { kind, id } = action.context;
  if (kind === 'tour') return `/tours/${id}`;
  if (kind === 'itinerary') return `/itinerary/${id}`;
  if (kind === 'refund') return `/bookings/${id}/refund`;
  return null;
}

function pairCardActions(actions: ChatAction[]): CardActionRow[] {
  const rows: CardActionRow[] = [];
  for (let i = 0; i < actions.length; i += 1) {
    const current = actions[i];
    const next = actions[i + 1];
    if (
      current.type === 'selectContext' &&
      next?.type === 'navigate' &&
      expectedNavigateUrl(current) === next.url
    ) {
      rows.push({ kind: 'paired', select: current, navigate: next });
      i += 1;
      continue;
    }
    rows.push({ kind: 'single', action: current });
  }
  return rows;
}

function SupportChatActionsList({
  actions,
  pending,
  unauthorized,
  allowItinerary,
  onNavigate,
  onSelectContext,
}: {
  actions: ChatAction[];
  pending: boolean;
  unauthorized: boolean;
  allowItinerary: boolean;
  onNavigate: () => void;
  onSelectContext: (action: Extract<ChatAction, { type: 'selectContext' }>) => void;
}) {
  const imageActions = actions.filter((a) => a.type === 'navigate' && !!a.imageUrl);
  const isSingleFeatured = imageActions.length === 1;
  const pillNavActions = imageActions.length > 0
    ? actions.filter((a) => a.type === 'navigate' && !a.imageUrl && !a.description)
    : [];
  const cardRows = pairCardActions(actions.filter((a) => !pillNavActions.includes(a)));

  return (
    <>
      {cardRows.length ? <ul className="mt-3 space-y-2" aria-label="Thao tác gợi ý">
        {cardRows.map((row, actionIndex) => <li key={actionIndex}>
          {row.kind === 'paired' ? (
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-2 transition hover:border-[#174B4A] hover:bg-white">
              <button type="button" onClick={() => onSelectContext(row.select)}
                disabled={pending || unauthorized || (!allowItinerary && row.select.context.kind === 'itinerary')}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A] disabled:opacity-60">
                {row.select.imageUrl || row.navigate.imageUrl ? (
                  <ActionImageThumbnail src={(row.select.imageUrl ?? row.navigate.imageUrl)!} alt={row.select.label} />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[13px] font-semibold text-[#1C2928] [overflow-wrap:anywhere]">{row.select.label}</span>
                  {row.select.description || row.navigate.description ? (
                    <span className="mt-0.5 block break-words text-xs text-[#5B6E69] [overflow-wrap:anywhere]">{row.select.description ?? row.navigate.description}</span>
                  ) : null}
                </span>
              </button>
              <Link href={row.navigate.url} prefetch={false} onClick={onNavigate} aria-label={row.navigate.label}
                className="shrink-0 rounded-lg bg-[#E8F0EA] px-2.5 py-1.5 text-[11.5px] font-bold text-[#174B4A] transition hover:bg-[#DCE9E0] focus-visible:ring-2 focus-visible:ring-[#174B4A]">
                Xem →
              </Link>
            </div>
          ) : row.action.type === 'navigate' ? (
            row.action.imageUrl ? (
              isSingleFeatured ? (
                <Link href={row.action.url} prefetch={false} onClick={onNavigate}
                  className="block overflow-hidden rounded-2xl border border-[#DCE2DD] bg-[#F7F5EF] transition hover:border-[#174B4A] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#174B4A]">
                  <FeaturedActionImage src={row.action.imageUrl} alt={row.action.label} />
                  <span className="flex items-center justify-between gap-2.5 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[13.5px] font-bold text-[#1C2928] [overflow-wrap:anywhere]">{row.action.label}</span>
                      {row.action.description ? <span className="mt-0.5 block break-words text-[11.5px] text-[#5B6E69] [overflow-wrap:anywhere]">{row.action.description}</span> : null}
                    </span>
                    <span className="shrink-0 rounded-lg bg-[#E8F0EA] px-2.5 py-1 text-[11.5px] font-bold text-[#174B4A]">
                      Xem →
                    </span>
                  </span>
                </Link>
              ) : (
                <Link href={row.action.url} prefetch={false} onClick={onNavigate}
                  className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-2 transition hover:border-[#174B4A] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#174B4A]">
                  <ActionImageThumbnail src={row.action.imageUrl} alt={row.action.label} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[13px] font-bold text-[#1C2928] [overflow-wrap:anywhere]">{row.action.label}</span>
                    {row.action.description ? <span className="mt-0.5 block break-words text-[11.5px] text-[#5B6E69] [overflow-wrap:anywhere]">{row.action.description}</span> : null}
                  </span>
                  <span className="shrink-0 rounded-lg bg-[#E8F0EA] px-2 py-1 text-[11.5px] font-bold text-[#174B4A]">
                    Xem →
                  </span>
                </Link>
              )
            ) : (
              <Link href={row.action.url} prefetch={false} onClick={onNavigate}
                className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2.5 transition hover:border-[#174B4A] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#174B4A]">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[13px] font-semibold text-[#1C2928] [overflow-wrap:anywhere]">{row.action.label}</span>
                  {row.action.description ? <span className="mt-0.5 block break-words text-xs text-[#5B6E69] [overflow-wrap:anywhere]">{row.action.description}</span> : null}
                </span>
                <span className="material-symbols-outlined shrink-0 text-[18px] text-[#174B4A]" aria-hidden="true">arrow_forward</span>
              </Link>
            )
          ) : (() => {
            const selectAction = row.action;
            return (
              <button type="button" onClick={() => onSelectContext(selectAction)}
                disabled={pending || unauthorized || (!allowItinerary && selectAction.context.kind === 'itinerary')}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-2.5 text-left transition hover:border-[#174B4A] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#174B4A] disabled:opacity-60">
                {selectAction.imageUrl ? <ActionImageThumbnail src={selectAction.imageUrl} alt={selectAction.label} /> : null}
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[13px] font-semibold text-[#1C2928] [overflow-wrap:anywhere]">{selectAction.label}</span>
                  {selectAction.description ? <span className="mt-0.5 block break-words text-xs text-[#5B6E69] [overflow-wrap:anywhere]">{selectAction.description}</span> : null}
                </span>
                <span className="material-symbols-outlined shrink-0 text-[18px] text-[#174B4A]" aria-hidden="true">chat_bubble_outline</span>
              </button>
            );
          })()}
        </li>)}
      </ul> : null}
      {pillNavActions.length ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Điều hướng mở rộng">
          {pillNavActions.map((action, pillIndex) => action.type === 'navigate' ? (
            <Link key={pillIndex} href={action.url} prefetch={false} onClick={onNavigate}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#C5D9CE] bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A] transition hover:bg-[#DCE9E0] focus-visible:ring-2 focus-visible:ring-[#174B4A]">
              <span>{action.label}</span>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_forward</span>
            </Link>
          ) : null)}
        </div>
      ) : null}
    </>
  );
}

export function SupportChat({ avoidMessenger = false }: { avoidMessenger?: boolean } = {}) {
  const { status, context } = useWebSession();
  if (status !== 'authenticated' || !context || !['Traveler', 'TourOperator'].includes(context.role)) return null;
  // Credential replacement also discards old conversations after reauthentication.
  return <SupportChatPanel key={`${context.userId}:${context.accessToken}`} accessToken={context.accessToken} allowItinerary={context.role === 'Traveler'} avoidMessenger={avoidMessenger} />;
}

function SupportChatPanel({ accessToken, allowItinerary, avoidMessenger }: { accessToken: string; allowItinerary: boolean; avoidMessenger: boolean }) {
  const id = useId();
  const pathname = usePathname();
  const pageMatch = /^(?:\/tours\/([0-9]+)(?:\/book)?|\/itinerary\/([0-9]+)|\/bookings\/([0-9]+)\/refund)$/.exec(pathname ?? '');
  const pageContext = pageMatch ? {
    kind: pageMatch[1] ? 'tour' : pageMatch[2] ? 'itinerary' : 'refund',
    id: pageMatch[1] ?? pageMatch[2] ?? pageMatch[3],
  } : undefined;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const announce = () => window.dispatchEvent(new CustomEvent('tripmate:support-state', { detail: { open } }));
    window.addEventListener('tripmate:request-support-state', announce);
    announce();
    return () => window.removeEventListener('tripmate:request-support-state', announce);
  }, [open]);
  useEffect(() => () => {
    window.dispatchEvent(new CustomEvent('tripmate:support-state', { detail: { open: false } }));
  }, []);
  useEffect(() => {
    const hideForMessenger = () => setOpen(false);
    const toggle = () => setOpen(previous => !previous);
    window.addEventListener('tripmate:open-messenger', hideForMessenger);
    window.addEventListener('tripmate:toggle-support', toggle);
    return () => { window.removeEventListener('tripmate:open-messenger', hideForMessenger); window.removeEventListener('tripmate:toggle-support', toggle); };
  }, []);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [selection, setSelection] = useState<{ pathname: string; context: ChatContext | null } | null>(null);
  const selectedContext = selection?.pathname === pathname ? selection.context :
    isChatContext(pageContext) && (allowItinerary || pageContext.kind !== 'itinerary') ? pageContext : undefined;
  const [pending, setPending] = useState<ChatRequest | null>(null);
  const [failed, setFailed] = useState<ChatRequest | null>(null);
  const [error, setError] = useState<SupportChatError | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const [previousPathname, setPreviousPathname] = useState(pathname);

  // Adjust route-bound state together while retaining the transcript across navigation.
  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    setSelection(null);
  }

  useEffect(() => () => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  useEffect(() => {
    if (open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, pending, error, open]);
  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    if (textarea.scrollHeight > 0) {
      textarea.style.height = `${Math.min(textarea.scrollHeight, 112)}px`;
    }
  }, [draft, open]);

  const cancelPending = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPending(null);
    setFailed(null);
    setError(previous => previous?.status === 401 ? previous : null);
  }, []);

  const resetConversation = useCallback(() => {
    cancelPending();
    setMessages([]);
    setDraft('');
  }, [cancelPending, setMessages, setDraft]);

  useEffect(() => AuthStorage.subscribe(() => {
    if (AuthStorage.getAccessToken() !== accessToken) {
      resetConversation();
      setError(null);
      setSelection(null);
      setOpen(false);
    }
  }), [accessToken, resetConversation]);

  useEffect(() => {
    function onOpen(event: Event) {
      const detail = (event as CustomEvent<SupportChatOpenDetail>).detail;
      const session = AuthStorage.getContext();
      if (!detail || !isChatContext(detail.context) || session?.accessToken !== accessToken ||
        detail.userId !== session.userId || (!allowItinerary && detail.context.kind === 'itinerary')) return;
      cancelPending();
      setSelection({ pathname, context: detail.context });
      setOpen(true);
      inputRef.current?.focus();
    }
    window.addEventListener(SUPPORT_CHAT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(SUPPORT_CHAT_OPEN_EVENT, onOpen);
  }, [accessToken, allowItinerary, pathname, cancelPending]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function submit(request: ChatRequest) {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setPending(request);
    setFailed(null);
    setError(null);
    const isCurrent = () => !controller.signal.aborted && requestRef.current === controller &&
      AuthStorage.getAccessToken() === accessToken;
    try {
      const response = await sendSupportMessage(request, accessToken, controller.signal);
      if (!isCurrent()) return;
      setMessages((previous) => [...previous,
        { role: 'user', content: request.message },
        { role: 'assistant', content: response.answer, sources: response.sources, actions: response.actions },
      ]);
      setDraft(current => current.trim() === request.message.trim() ? '' : current);
    } catch (cause) {
      if (!isCurrent()) return;
      setFailed(request);
      setError(cause instanceof SupportChatError ? cause : new SupportChatError(503));
    } finally {
      if (isCurrent()) {
        setPending(null);
        requestRef.current = null;
      }
    }
  }

  const canSend = !!draft.trim() && draft.length <= 2000 && !pending && error?.status !== 401;

  function requestFor(message: string, context?: ChatContext | null): ChatRequest {
    return { message,
      // A UTF-16 length limit can cut an emoji between its surrogate code units.
      history: messages.slice(-10).map(({ role, content }) => ({
        role, content: content.slice(0, 2000).replace(/[\uD800-\uDBFF]$/, ''),
      })),
      ...(context ? { context } : {}),
    };
  }

  function sendDraft() {
    if (!canSend) return;
    void submit(requestFor(draft.trim(), selectedContext));
  }

  function selectAction(action: Extract<ChatAction, { type: 'selectContext' }>) {
    if (requestRef.current || pending || error?.status === 401 || (!allowItinerary && action.context.kind === 'itinerary')) return;
    cancelPending();
    setSelection({ pathname, context: action.context });
    void submit(requestFor(action.prompt, action.context));
  }

  const starterPrompts = allowItinerary ? TRAVELER_STARTER_PROMPTS : OPERATOR_STARTER_PROMPTS;

  return (
    <div data-support-position="right" data-messenger-active={avoidMessenger} className={`pointer-events-none fixed bottom-4 right-4 max-w-[calc(100vw-2rem)] font-sans text-[#1C2928] ${open ? 'z-[60]' : 'z-[45] [body:has([data-compare-tray])_&]:bottom-36'}`}>
      {open ? (
        <section id={id} aria-label="Cuộc trò chuyện hỗ trợ" onKeyDown={(event) => {
          if (event.key === 'Escape') { event.stopPropagation(); close(); }
        }} className="pointer-events-auto mb-3 flex h-[min(640px,calc(100dvh-6.5rem))] w-[26.5rem] max-w-full flex-col overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-2xl">
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#DCE2DD] bg-white px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#174B4A] to-[#246A68] text-white shadow-xs" aria-hidden="true">
                <span className="material-symbols-outlined !text-[20px]">support_agent</span>
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-[15px] font-bold text-[#1C2928]">Hỗ trợ TripMate</h2>
                  <span className="rounded-full border border-[#C5D9CE] bg-[#E8F0EA] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#174B4A]">
                    AI
                  </span>
                </div>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[#5B6E69]">
                  <span className="inline-block size-1.5 rounded-full bg-[#0E7A56]" aria-hidden="true" />
                  Gợi ý địa điểm, tour &amp; lịch trình
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={resetConversation}
                aria-label="Xóa trò chuyện"
                title="Xóa trò chuyện"
                className="flex min-h-10 min-w-10 items-center justify-center rounded-xl text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928] focus-visible:ring-2 focus-visible:ring-[#174B4A]"
              >
                <span className="material-symbols-outlined !text-[18px]" aria-hidden="true">refresh</span>
              </button>
              <button
                type="button"
                onClick={close}
                aria-label="Đóng chat hỗ trợ"
                title="Đóng chat hỗ trợ"
                className="flex min-h-10 min-w-10 items-center justify-center rounded-xl text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928] focus-visible:ring-2 focus-visible:ring-[#174B4A]"
              >
                <span className="material-symbols-outlined !text-[19px]" aria-hidden="true">close</span>
              </button>
            </div>
          </header>
          {selectedContext ? <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#C5D9CE] bg-[#E8F0EA] px-4 py-1.5 text-xs font-semibold text-[#174B4A]">
            <span className="min-w-0 break-words">{selectedContext.kind} #{selectedContext.id}</span>
            <button type="button" aria-label="Bỏ ngữ cảnh" className="min-h-8 rounded-full bg-[#174B4A]/10 px-2.5 text-[11px] font-bold text-[#174B4A] transition hover:bg-[#174B4A]/15 focus-visible:ring-2 focus-visible:ring-[#174B4A]" onClick={() => {
              cancelPending(); setSelection({ pathname, context: null });
            }}>Bỏ</button>
          </div> : null}
          <div ref={logRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#F7F5EF] px-3.5 py-4" data-lenis-prevent>
            <article className="mb-4 flex items-start gap-2" aria-label="Lời chào từ trợ lý TripMate">
              <span className="mt-5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]" aria-hidden="true">
                <span className="material-symbols-outlined !text-[15px]">smart_toy</span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col items-start">
                <p className="mb-1 flex items-center gap-1.5 px-0.5 text-[11px] font-bold text-[#174B4A]">
                  <span>Hỗ trợ TripMate</span>
                  <span className="rounded-full border border-[#C5D9CE] bg-[#E8F0EA] px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[#174B4A]">
                    AI
                  </span>
                </p>
                <div className="w-full rounded-2xl rounded-tl-xs border border-[#DCE2DD] bg-white px-3.5 py-3 text-sm text-[#1C2928] shadow-xs">
                  <p className="font-semibold leading-relaxed text-[#1C2928]">
                    Xin chào! Mình là trợ lý AI của TripMate. Mình có thể giúp gì cho bạn hôm nay?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                    Hãy hỏi về tour, đơn đặt tour, hoàn tiền hoặc lịch trình.
                  </p>
                  {!messages.length && !pending ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {starterPrompts.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={error?.status === 401}
                          onClick={() => void submit(requestFor(item.prompt, selectedContext))}
                          className="rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 py-1 text-[11.5px] font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] hover:text-[#174B4A] disabled:opacity-50"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </article>
            <div role="log" aria-label="Nội dung trò chuyện" aria-live="polite" aria-relevant="additions text" className="space-y-4">
              {messages.map((message, index) => (
                message.role === 'user' ? (
                  <article key={index} className="flex justify-end">
                    <div className="flex max-w-[82%] flex-col items-end">
                      <p className="mb-1 px-1 text-[11px] font-semibold text-[#5B6E69]">Bạn</p>
                      <div className="rounded-2xl rounded-br-xs bg-[#174B4A] px-3.5 py-2.5 text-sm text-white shadow-xs">
                        <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed [overflow-wrap:anywhere]">{message.content}</p>
                      </div>
                    </div>
                  </article>
                ) : (
                  <article key={index} className="flex items-start gap-2">
                    <span className="mt-5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]" aria-hidden="true">
                      <span className="material-symbols-outlined !text-[15px]">smart_toy</span>
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col items-start">
                      <p className="mb-1 flex items-center gap-1.5 px-0.5 text-[11px] font-bold text-[#174B4A]">
                        <span>Hỗ trợ TripMate</span>
                        <span className="rounded-full border border-[#C5D9CE] bg-[#E8F0EA] px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[#174B4A]">
                          AI
                        </span>
                      </p>
                      <div className="w-full rounded-2xl rounded-tl-xs border border-[#DCE2DD] bg-white px-3.5 py-3 text-sm text-[#1C2928] shadow-xs">
                        <SupportChatAnswer text={message.content} />
                        {message.actions?.length ? (
                          <SupportChatActionsList
                            actions={message.actions}
                            pending={!!pending}
                            unauthorized={error?.status === 401}
                            allowItinerary={allowItinerary}
                            onNavigate={close}
                            onSelectContext={selectAction}
                          />
                        ) : null}
                        {message.sources?.length ? <details className="mt-3 border-t border-dashed border-[#DCE2DD] pt-1.5 text-xs text-[#5B6E69]">
                          <summary className="min-h-9 cursor-pointer content-center rounded-lg font-semibold text-[#174B4A] focus-visible:ring-2 focus-visible:ring-[#174B4A]">Nguồn tham khảo ({message.sources.length})</summary>
                          <ul className="space-y-1 pt-1" aria-label="Nguồn tham khảo">
                          {message.sources.map((source, sourceIndex) => {
                            const href = safeSourcePath(source.url);
                            return <li key={`${source.id}-${sourceIndex}`} className="break-words [overflow-wrap:anywhere]">
                              {href ? <Link href={href} prefetch={false} className="inline-flex min-h-9 items-center text-[#174B4A] underline focus-visible:ring-2 focus-visible:ring-[#174B4A]">{source.title}</Link> : source.title}
                            </li>;
                          })}
                          </ul>
                        </details> : null}
                      </div>
                    </div>
                  </article>
                )
              ))}
              {pending ? (
                <>
                  <article className="flex justify-end">
                    <div className="flex max-w-[82%] flex-col items-end">
                      <p className="mb-1 px-1 text-[11px] font-semibold text-[#5B6E69]">Bạn</p>
                      <div className="rounded-2xl rounded-br-xs bg-[#174B4A] px-3.5 py-2.5 text-sm text-white shadow-xs">
                        <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed [overflow-wrap:anywhere]">{pending.message}</p>
                      </div>
                    </div>
                  </article>
                  <div className="flex items-start gap-2">
                    <span className="mt-5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]" aria-hidden="true">
                      <span className="material-symbols-outlined !text-[15px]">smart_toy</span>
                    </span>
                    <div className="flex flex-col items-start">
                      <p className="mb-1 flex items-center gap-1.5 px-0.5 text-[11px] font-bold text-[#174B4A]">
                        <span>Hỗ trợ TripMate</span>
                        <span className="rounded-full border border-[#C5D9CE] bg-[#E8F0EA] px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[#174B4A]">AI</span>
                      </p>
                      <div role="status" className="inline-flex items-center gap-2 rounded-2xl rounded-tl-xs border border-[#DCE2DD] bg-white px-3.5 py-2.5 text-xs font-medium text-[#5B6E69] shadow-xs">
                        <span className="inline-flex items-center gap-1" aria-hidden="true">
                          <span className="size-1.5 animate-pulse rounded-full bg-[#174B4A]" />
                          <span className="size-1.5 animate-pulse rounded-full bg-[#174B4A] [animation-delay:150ms]" />
                          <span className="size-1.5 animate-pulse rounded-full bg-[#174B4A] [animation-delay:300ms]" />
                        </span>
                        Bộ phận hỗ trợ đang trả lời…
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
            {error ? <div className="mt-3 rounded-xl border border-[#FECDD3] bg-[#FFF5F6] p-3 text-sm text-[#991B1B]">
              <p role="alert" className="font-medium">{error.message}</p>
              {error.status === 401 ? <Link href="/sign-in" className="mt-1 inline-flex min-h-10 items-center font-semibold underline focus-visible:ring-2 focus-visible:ring-[#174B4A]" onClick={() => AuthStorage.clear()}>Đăng nhập lại</Link> : null}
              {failed && [429, 503].includes(error.status) ? <ActionButton variant="outline" className="mt-2" onClick={() => void submit(failed)}>Thử lại</ActionButton> : null}
            </div> : null}
          </div>
          <form className="shrink-0 border-t border-[#DCE2DD] bg-white px-3.5 py-2.5" onSubmit={(event) => { event.preventDefault(); sendDraft(); }}>
            <label htmlFor={`${id}-message`} className="sr-only">Tin nhắn</label>
            <div className="flex items-end gap-2 rounded-2xl border border-[#DCE2DD] bg-[#F7F5EF] py-1.5 pl-3.5 pr-1.5 transition focus-within:border-[#174B4A] focus-within:bg-white">
              <textarea ref={inputRef} id={`${id}-message`} rows={Math.min(5, Math.max(1, draft.split('\n').length))} maxLength={2000} value={draft}
                placeholder="Hỏi địa điểm, ảnh POI, tour, lịch trình…"
                disabled={!!pending || error?.status === 401}
                className="max-h-28 min-h-8 w-full resize-none bg-transparent py-1 text-sm text-[#1C2928] placeholder:text-[#5B6E69] focus:outline-hidden disabled:opacity-60"
                aria-describedby={`${id}-message-help`} onChange={(event) => {
                  setDraft(event.target.value);
                  setFailed(null);
                  if (error?.status !== 401) setError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault(); sendDraft();
                  }
                }} />
              <button
                type="submit"
                disabled={!canSend}
                aria-label="Gửi"
                title="Gửi"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#174B4A] text-white transition hover:bg-[#103B39] focus-visible:ring-2 focus-visible:ring-[#174B4A] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="material-symbols-outlined !text-[18px]" aria-hidden="true">send</span>
              </button>
            </div>
            <p id={`${id}-message-help`} className="mt-1.5 flex justify-between px-1 text-[11px] text-[#5B6E69]">
              <span>Enter để gửi · Shift+Enter xuống dòng</span>
              <span className="tabular-nums">{draft.length}/2000</span>
            </p>
          </form>
        </section>
      ) : null}
      <button ref={triggerRef} type="button" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={pending && !open ? 'Bộ phận hỗ trợ đang trả lời…' : 'Chat hỗ trợ'}
        title={pending && !open ? 'Hỗ trợ đang trả lời…' : 'Hỗ trợ TripMate'} onClick={() => setOpen(!open)} className="pointer-events-auto ml-auto grid size-12 shrink-0 place-items-center rounded-full border-2 border-brand-border bg-brand-teal text-white shadow-lg transition hover:bg-brand-navy focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2">
        <span className="material-symbols-outlined !text-[24px] leading-none" aria-hidden="true">support_agent</span>
        <span className="sr-only">{pending && !open ? 'Bộ phận hỗ trợ đang trả lời…' : 'Chat hỗ trợ'}</span>
      </button>
    </div>
  );
}

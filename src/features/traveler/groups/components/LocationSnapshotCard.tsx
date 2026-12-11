'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildStaticMapPreviewUrl,
  fetchConversationLocations,
  fetchLocationShare,
  type ConversationLiveLocation,
  type LocationShareSnapshot,
} from '../services/locationSharesApi';
import { chatError, type Thread } from './useMessenger';
import { useChatDialog } from './useChatDialog';

function formatShareTime(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}

function StaticMiniMap({
  latitude,
  longitude,
  heightClass = 'h-28',
}: {
  latitude?: number;
  longitude?: number;
  heightClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const url =
    typeof latitude === 'number' && typeof longitude === 'number'
      ? buildStaticMapPreviewUrl(latitude, longitude)
      : null;

  if (url && !imgFailed) {
    return (
      <div className={`relative w-full overflow-hidden bg-brand-lightTeal ${heightClass}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Xem trước bản đồ vị trí"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/20 to-transparent"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`relative flex w-full items-center justify-center overflow-hidden bg-[#dfe8e5] ${heightClass}`}
    >
      <svg viewBox="0 0 320 120" className="absolute inset-0 h-full w-full opacity-65">
        <path d="M0 30 L320 16 M0 78 L320 96 M84 0 L68 120 M218 0 L240 120" stroke="#ffffff" strokeWidth="6" fill="none" />
        <path d="M120 0 C140 50, 175 70, 210 120" stroke="#b9d6dc" strokeWidth="10" fill="none" />
      </svg>
      <span className="relative grid size-9 place-items-center rounded-full border-2 border-white bg-brand-navy text-white shadow-md">
        <span className="material-symbols-outlined !text-[18px]">location_on</span>
      </span>
    </div>
  );
}

export function LocationSnapshotCard({
  shareId,
  thread,
  fallbackSenderName,
  timeLabel,
}: {
  shareId: string;
  thread?: Thread;
  fallbackSenderName?: string;
  timeLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<LocationShareSnapshot | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetchLocationShare(shareId, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setPreview(data);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [shareId]);

  const sender = preview?.senderName || fallbackSenderName || 'Thành viên';
  const active = preview ? preview.isActive : true;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full overflow-hidden rounded-xl border border-brand-border bg-white text-left text-brand-textPrimary transition hover:border-brand-teal"
      >
        <div className="relative">
          <StaticMiniMap latitude={preview?.latitude} longitude={preview?.longitude} />
          <span
            className={`absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm ${
              active
                ? 'bg-brand-navy text-white'
                : 'bg-white/95 text-brand-textSecondary'
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${active ? 'bg-emerald-400' : 'bg-slate-400'}`}
            />
            {active ? 'Đang chia sẻ' : 'Đã dừng'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold">Vị trí được chia sẻ</span>
            <span className="block truncate text-xs text-brand-textSecondary">
              {sender}
              {preview
                ? ` · ${preview.latitude.toFixed(4)}, ${preview.longitude.toFixed(4)}`
                : timeLabel
                  ? ` · ${timeLabel}`
                  : ' · Chạm để xem bản đồ'}
            </span>
          </div>
          <span className="shrink-0 rounded-lg bg-brand-lightTeal px-2.5 py-1 text-xs font-semibold text-brand-navy">
            Xem
          </span>
        </div>
      </button>
      {open &&
        createPortal(
          <LocationDialog
            shareId={shareId}
            thread={thread}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}

function LocationDialog({
  shareId,
  thread,
  onClose,
}: {
  shareId: string;
  thread?: Thread;
  onClose: () => void;
}) {
  const ref = useChatDialog(onClose);
  const [result, setResult] = useState<{
    data?: LocationShareSnapshot;
    error?: string;
    retry: number;
  } | null>(null);
  const [live, setLive] = useState<ConversationLiveLocation[]>([]);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    fetchLocationShare(shareId, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setResult({ data, retry });
      })
      .catch((error) => {
        if (!abort.signal.aborted) setResult({ error: chatError(error), retry });
      });
    if (thread) {
      fetchConversationLocations(thread, abort.signal)
        .then((rows) => {
          if (!abort.signal.aborted) setLive(rows);
        })
        .catch(() => {});
    }
    return () => abort.abort();
  }, [shareId, thread, retry]);

  const current = result?.retry === retry ? result : null;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-snapshot-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-2xl bg-white text-brand-textPrimary shadow-xl">
        <header className="flex items-center gap-3 border-b border-brand-border p-4">
          <h2 id="location-snapshot-title" className="min-w-0 flex-1 text-base font-bold">
            Vị trí được chia sẻ
          </h2>
          <button
            type="button"
            className="min-h-10 rounded-xl border border-brand-border px-3 text-xs font-semibold text-brand-navy hover:bg-brand-lightTeal"
            onClick={() => setRetry((n) => n + 1)}
          >
            Làm mới
          </button>
          <button
            type="button"
            className="min-h-10 rounded-xl border border-brand-border px-3 text-sm"
            onClick={onClose}
          >
            Đóng
          </button>
        </header>
        <div className="min-h-0 space-y-3 overflow-y-auto p-4">
          {!current ? (
            <p role="status">Đang tải thông tin vị trí…</p>
          ) : current.error ? (
            <div role="alert" className="space-y-3 text-sm">
              <p>{current.error}</p>
              <button
                type="button"
                className="rounded-xl border border-brand-border px-3 py-2"
                onClick={() => setRetry((n) => n + 1)}
              >
                Thử lại
              </button>
            </div>
          ) : (
            current.data && (
              <>
                <div className="overflow-hidden rounded-xl border border-brand-border">
                  <StaticMiniMap
                    latitude={current.data.latitude}
                    longitude={current.data.longitude}
                    heightClass="h-44"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{current.data.senderName}</p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      current.data.isActive
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {current.data.isActive ? 'Đang chia sẻ' : 'Đã dừng chia sẻ'}
                  </span>
                </div>
                <p className="text-xs text-brand-textSecondary">
                  Chia sẻ lúc {formatShareTime(current.data.sharedAtUtc)}
                </p>
                <div className="rounded-xl border border-brand-border bg-brand-surface p-3 font-mono text-xs text-brand-textPrimary">
                  Tọa độ: {current.data.latitude.toFixed(6)}, {current.data.longitude.toFixed(6)}
                </div>
                {live.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-brand-border bg-brand-surface p-3">
                    <p className="text-xs font-semibold text-brand-navy">
                      Đang chia sẻ trong đoạn chat ({live.length})
                    </p>
                    <ul className="space-y-1 text-xs">
                      {live.map((item) => (
                        <li key={item.userId} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{item.displayName}</span>
                          <span className="shrink-0 font-mono text-[11px] text-brand-textSecondary">
                            {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)} · {formatShareTime(item.recordedAtUtc)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}

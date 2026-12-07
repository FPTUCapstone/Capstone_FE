'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchLocationShare, type LocationShareSnapshot } from '../services/locationSharesApi';
import { chatError } from './useMessenger';
import { useChatDialog } from './useChatDialog';

export function LocationSnapshotCard({ shareId }: { shareId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-start gap-2 rounded-xl border border-brand-border bg-white p-3 text-left text-brand-textPrimary hover:bg-brand-lightTeal"
      >
        <span className="material-symbols-outlined !text-[20px] text-brand-teal" aria-hidden="true">
          location_on
        </span>
        <span>
          <span className="block text-sm font-semibold">Vị trí được chia sẻ</span>
          <span className="text-xs text-brand-textSecondary">Xem tọa độ &amp; bản đồ</span>
        </span>
      </button>
      {open && createPortal(<LocationDialog shareId={shareId} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function LocationDialog({ shareId, onClose }: { shareId: string; onClose: () => void }) {
  const ref = useChatDialog(onClose);
  const [result, setResult] = useState<{ data?: LocationShareSnapshot; error?: string; retry: number } | null>(null);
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
    return () => abort.abort();
  }, [shareId, retry]);

  const current = result?.retry === retry ? result : null;
  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(iso));

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-snapshot-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="flex max-h-[85dvh] w-full max-w-sm flex-col rounded-2xl bg-white text-brand-textPrimary shadow-xl">
        <header className="flex items-center gap-3 border-b border-brand-border p-4">
          <h2 id="location-snapshot-title" className="min-w-0 flex-1 text-base font-bold">
            Vị trí được chia sẻ
          </h2>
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
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm">{current.data.senderName}</p>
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
                  Chia sẻ lúc {formatTime(current.data.sharedAtUtc)}
                </p>
                <div className="rounded-xl border border-brand-border bg-brand-surface p-3 font-mono text-xs text-brand-textPrimary">
                  Tọa độ: {current.data.latitude.toFixed(6)}, {current.data.longitude.toFixed(6)}
                </div>
                <a
                  href={`https://www.google.com/maps?q=${encodeURIComponent(`${current.data.latitude},${current.data.longitude}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-teal"
                >
                  <span className="material-symbols-outlined !text-[18px]" aria-hidden="true">
                    map
                  </span>
                  Mở trên Google Maps
                </a>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}

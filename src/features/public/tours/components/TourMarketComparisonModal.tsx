'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

import { getTourMarketPrices } from '../services/tourMarketPriceApi';
import type { TourMarketComparisonDto } from '../types/marketPrice';
import type { TourSearchItemDto } from '../types/tour';
import { TourMarketComparisonPanel } from './TourMarketComparisonPanel';

interface TourMarketComparisonModalProps {
  tour: TourSearchItemDto | null;
  detailHref?: string;
  isDemo?: boolean;
  onClose: () => void;
}

export function TourMarketComparisonModal({
  tour,
  detailHref,
  isDemo = false,
  onClose,
}: TourMarketComparisonModalProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [fetchState, setFetchState] = useState<
    | { key: string; status: 'success'; data: TourMarketComparisonDto }
    | { key: string; status: 'error'; error: string }
    | null
  >(null);

  const cycleKey = tour && !isDemo ? `${tour.tourId}:${attempt}` : '';

  useEffect(() => {
    if (!tour) return;
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [tour, onClose]);

  useEffect(() => {
    if (!tour || !cycleKey) return;

    const controller = new AbortController();

    getTourMarketPrices(tour.tourId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setFetchState({ key: cycleKey, status: 'success', data });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setFetchState({
          key: cycleKey,
          status: 'error',
          error:
            err instanceof Error && err.message
              ? err.message
              : 'Không thể tải dữ liệu so sánh giá với các nơi bán tour khác.',
        });
      });

    return () => controller.abort();
  }, [tour, cycleKey]);

  const currentFetch = cycleKey && fetchState?.key === cycleKey ? fetchState : null;
  const comparison = currentFetch?.status === 'success' ? currentFetch.data : null;
  const error = currentFetch?.status === 'error' ? currentFetch.error : null;
  const loading = Boolean(cycleKey) && currentFetch === null;

  if (!tour) return null;

  const targetHref = detailHref ?? `/tours/${encodeURIComponent(tour.tourId)}#section-price-comparison`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#ECEEEB] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#174B4A]">
              So sánh giá thị trường
            </p>
            <h2 id={titleId} className="mt-0.5 text-lg font-black text-[#1C2928] sm:text-xl">
              {tour.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B6E69]">
              {tour.operatorName} · {tour.durationDays} ngày
              {tour.destinations.length > 0 ? ` · ${tour.destinations.join(', ')}` : ''}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng so sánh giá"
            className="min-h-10 min-w-10 shrink-0 cursor-pointer rounded-xl border border-[#DCE2DD] text-lg font-bold text-[#4A5D58] hover:bg-[#F7F5EF]"
          >
            ×
          </button>
        </div>

        <div className="mt-4">
          <TourMarketComparisonPanel
            tourTitle={comparison?.tourTitle ?? tour.title}
            destinations={comparison?.destinations ?? tour.destinations}
            durationDays={comparison?.durationDays ?? tour.durationDays}
            tripMatePrice={comparison?.tripMatePrice ?? tour.basePrice}
            references={comparison?.references ?? []}
            quickSearchLinks={comparison?.quickSearchLinks}
            loading={loading}
            error={error}
            onRetry={() => setAttempt((value) => value + 1)}
            compact
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#ECEEEB] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#DCE2DD] px-4 py-2 text-xs font-bold text-[#4A5D58] transition hover:bg-[#F7F5EF]"
          >
            Đóng
          </button>
          <Link
            href={targetHref}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
          >
            <span>Xem chi tiết &amp; đặt tour</span>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}

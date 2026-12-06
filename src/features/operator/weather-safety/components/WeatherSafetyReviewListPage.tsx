'use client';

import { errorText } from '@/lib/vietnameseText';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { WeatherSafetyReview, WeatherSafetyReviewStatus } from '../types';
import { listWeatherSafetyReviews } from '../weatherSafetyApi';
import { WeatherSafetyReviewList } from './WeatherSafetyReviewList';
import { useWeatherSafetyRealtime } from '../realtime/useWeatherSafetyRealtime';
import { useWebSession } from '@/features/auth/session/useWebSession';

interface WeatherSafetyReviewListPageProps {
  onSelectReview?: (reviewId: number) => void;
}

export function WeatherSafetyReviewListPage({
  onSelectReview,
}: WeatherSafetyReviewListPageProps) {
  const router = useRouter();
  const { status: sessionStatus } = useWebSession();
  const [reviews, setReviews] = useState<WeatherSafetyReview[]>([]);
  const [allReviewsCache, setAllReviewsCache] = useState<WeatherSafetyReview[] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | WeatherSafetyReviewStatus>('ALL');
  const isFetchingRef = useRef<boolean>(false);

  const loadReviews = useCallback(async (isBackground = false) => {
    if (sessionStatus === 'restoring' || isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (!isBackground) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await listWeatherSafetyReviews(
        filter === 'ALL' ? undefined : filter
      );
      setReviews(data);
      if (filter === 'ALL') {
        setAllReviewsCache(data);
      }
      setError(null);
    } catch (err: unknown) {
      if (!isBackground) {
        const msg = errorText(err, 'Lỗi không xác định');
        setError(`Không thể tải danh sách cảnh báo: ${msg}`);
      }
    } finally {
      if (!isBackground) {
        setLoading(false);
      }
      isFetchingRef.current = false;
    }
  }, [filter, sessionStatus]);

  useWeatherSafetyRealtime({
    onRefreshHint: () => {
      void loadReviews(true);
    },
  });

  useEffect(() => {
    if (sessionStatus === 'restoring') return;
    let isMounted = true;
    listWeatherSafetyReviews(filter === 'ALL' ? undefined : filter)
      .then((data) => {
        if (isMounted) {
          setReviews(data);
          if (filter === 'ALL') {
            setAllReviewsCache(data);
          }
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          const msg = errorText(err, 'Lỗi không xác định');
          setError(`Không thể tải danh sách cảnh báo: ${msg}`);
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [filter, sessionStatus]);

  const handleSelectReview = (reviewId: number) => {
    if (onSelectReview) {
      onSelectReview(reviewId);
    } else {
      router.push(`/partner/weather-safety-reviews/${reviewId}`);
    }
  };

  const summarySource = allReviewsCache ?? reviews;
  const escalatedCount = summarySource.filter((r) => r.status === 'Escalated').length;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 pb-20">
      {/* Coastal Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#1C2928] sm:text-2xl">
            Cảnh báo an toàn thời tiết
          </h1>
          <p className="mt-1 text-xs text-[#5B6E69]">
            Theo dõi bản tin thiên tai, đối chiếu lịch khởi hành và chủ động quyết định vận hành đảm bảo an toàn hành khách.
          </p>
        </div>

        {escalatedCount > 0 && filter !== 'Escalated' && (
          <button
            type="button"
            onClick={() => setFilter('Escalated')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#F5B5C0] bg-white px-4 py-2 text-xs font-bold text-[#9F1239] shadow-xs transition hover:bg-[#FDECEF]"
          >
            <span className="material-symbols-outlined text-[16px] text-[#C8233F]" aria-hidden="true">
              warning
            </span>
            <span>Xử lý {escalatedCount} cảnh báo quá hạn</span>
          </button>
        )}
      </div>

      {/* Main Content State */}
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#DCE2DD] bg-white py-16 text-[#5B6E69] shadow-xs">
          <span className="material-symbols-outlined animate-spin text-4xl text-[#174B4A]" aria-hidden="true">
            progress_activity
          </span>
          <p className="text-sm font-medium">Đang tải danh sách cảnh báo thời tiết...</p>
        </div>
      ) : error ? (
        <div className="space-y-3 rounded-2xl border border-[#F5B5C0] bg-[#FDECEF] p-6 text-center shadow-xs">
          <span className="material-symbols-outlined text-3xl text-[#C8233F]" aria-hidden="true">
            error
          </span>
          <p className="text-sm font-semibold text-[#9F1239]">{error}</p>
          <button
            type="button"
            onClick={() => void loadReviews()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8233F] px-4 py-2 text-xs font-bold text-white transition hover:opacity-95"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Thử lại
          </button>
        </div>
      ) : reviews.length === 0 && filter === 'ALL' ? (
        <div className="space-y-2 rounded-2xl border border-dashed border-[#DCE2DD] bg-white p-12 text-center text-[#5B6E69] shadow-xs">
          <span className="material-symbols-outlined text-4xl text-[#8A9894]" aria-hidden="true">
            verified
          </span>
          <p className="text-sm font-medium">Hiện không có cảnh báo thời tiết nào cần xử lý.</p>
        </div>
      ) : (
        <WeatherSafetyReviewList
          reviews={reviews}
          summaryReviews={summarySource}
          selectedFilter={filter}
          onFilterChange={setFilter}
          onSelectReview={handleSelectReview}
        />
      )}
    </div>
  );
}

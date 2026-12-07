'use client';

import { useState, useRef, useEffect, useCallback, useId, useSyncExternalStore, useMemo } from 'react';
import Link from 'next/link';
import { ROUTES } from '@/lib/routes';
import { getTourDetail, searchTours } from '@/features/public/tours/services/tourApi';
import { TourThumbnail } from '@/features/public/tours/components/TourThumbnail';
import { TourApiError, type TourSearchItemDto } from '@/features/public/tours/types/tour';
import { formatVndPrice } from '@/features/public/tours/utils/tourQuery';

type LandingTour = Pick<TourSearchItemDto,
  'tourId' | 'title' | 'operatorName' | 'destinations' | 'durationDays' | 'basePrice' | 'currency' | 'thumbnailUrl'>;

const cities = ['Đà Nẵng', 'Hội An', 'Huế'];
const previewSize = 6;

async function readTours(city: string, ids: string[] | undefined, signal: AbortSignal): Promise<LandingTour[]> {
  if (ids === undefined) {
    const query = new URLSearchParams({ page: '1', pageSize: String(previewSize) });
    if (city) query.set('destination', city);
    return (await searchTours(query, signal)).items;
  }

  const picks = await Promise.all(ids.slice(0, previewSize).map(async (id) => {
    try {
      const tour = await getTourDetail(id, { signal });
      const thumbnailUrl = tour.imageDetails?.find(image => image.isPrimary)?.url ?? tour.images[0] ?? null;
      return { ...tour, thumbnailUrl };
    } catch (error) {
      // A published selection may refer to a tour that has since been withdrawn.
      if (error instanceof TourApiError && error.status === 404) return null;
      throw error;
    }
  }));
  return picks.filter(tour => tour !== null);
}

export function FeaturedToursSection({ featuredTourIds }: { featuredTourIds?: string[] }) {
  const [city, setCity] = useState('');
  const [attempt, setAttempt] = useState(0);

  return (
    <section id="tours" className="scroll-mt-20 border-b border-brand-border bg-background px-4 py-12 sm:px-8 sm:py-16">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="text-balance text-3xl font-black leading-tight tracking-tight text-text-primary sm:text-4xl">Tour trải nghiệm bản địa</h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
              Xem lịch trình, giá tour và ngày khởi hành của từng chuyến.
            </p>
          </div>
          <Link href={ROUTES.tours} className="inline-flex min-h-11 items-center gap-2 rounded-lg font-bold text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary focus-visible:outline-2">
            Xem tất cả tour <span aria-hidden="true">↗</span>
          </Link>
        </div>

        {featuredTourIds === undefined && (
          <div role="group" aria-label="Lọc tour theo điểm đến" className="mt-5 flex flex-wrap gap-2">
            {['', ...cities].map(value => (
              <button type="button" key={value} aria-pressed={city === value} onClick={() => setCity(value)}
                className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${city === value ? 'border-primary bg-primary text-white' : 'border-brand-border bg-surface text-text-secondary hover:border-primary'}`}>
                {value || 'Tất cả'}
              </button>
            ))}
          </div>
        )}

        <div className="mt-6">
          {featuredTourIds?.length === 0 ? (
            <p className="rounded-xl border border-brand-border bg-white p-5 text-text-secondary">Chưa có tour nổi bật.</p>
          ) : (
            <TourResults key={JSON.stringify([city, featuredTourIds, attempt])} city={city} ids={featuredTourIds} retry={() => setAttempt(value => value + 1)} />
          )}
        </div>
      </div>
    </section>
  );
}

function TourResults({ city, ids, retry }: { city: string; ids?: string[]; retry: () => void }) {
  const [result, setResult] = useState<LandingTour[] | 'error' | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    readTours(city, ids, controller.signal).then(
      tours => { if (!controller.signal.aborted) setResult(tours); },
      () => { if (!controller.signal.aborted) setResult('error'); },
    );
    return () => controller.abort();
  }, [city, ids]);

  if (result === null) return <p role="status" className="rounded-xl border border-brand-border bg-white p-5 text-text-secondary">Đang tải danh sách tour…</p>;
  if (result === 'error') {
    return (
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border bg-white px-5 py-3">
        <p className="text-text-secondary">Chưa thể tải danh sách tour.</p>
        <button type="button" onClick={retry} className="min-h-11 cursor-pointer rounded-lg px-3 font-bold text-primary underline underline-offset-4">Thử lại</button>
      </div>
    );
  }
  if (result.length === 0) {
    return <p role="status" className="rounded-xl border border-brand-border bg-white p-5 text-text-secondary">{city ? `Chưa có tour cho điểm đến ${city}.` : 'Chưa có tour để hiển thị.'}</p>;
  }
  return <TourCarousel tours={result} />;
}

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  mediaQuery.addEventListener?.('change', callback);
  return () => mediaQuery.removeEventListener?.('change', callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function TourCarousel({ tours }: { tours: LandingTour[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [withTransition, setWithTransition] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [stepSize, setStepSize] = useState(0);
  const [maxScroll, setMaxScroll] = useState(0);
  const [isMeasured, setIsMeasured] = useState(false);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef(0);
  const dragOffsetRef = useRef(0);
  const isDraggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const hasDraggedSignificantly = useRef(false);
  const carouselId = useId();

  // Measure card dimensions and track scrollability
  const updateDimensions = useCallback(() => {
    if (!trackRef.current || !containerRef.current) return;
    const container = containerRef.current;
    const track = trackRef.current;
    const containerWidth = container.clientWidth;
    const scrollWidth = track.scrollWidth;

    const firstCard = track.children[0] as HTMLElement | undefined;
    const secondCard = track.children[1] as HTMLElement | undefined;
    if (firstCard) {
      const cardWidth = firstCard.offsetWidth;
      const gap = secondCard
        ? secondCard.offsetLeft - (firstCard.offsetLeft + cardWidth)
        : 24;
      if (cardWidth > 0) {
        setStepSize(cardWidth + gap);
      }
    }

    if (containerWidth > 0 && scrollWidth > 0) {
      const measured = Math.max(0, scrollWidth - containerWidth);
      setMaxScroll(measured);
      setIsMeasured(true);
    }
  }, []);

  useEffect(() => {
    const handle = requestAnimationFrame(() => {
      updateDimensions();
    });

    const container = containerRef.current;
    if (!container) return () => cancelAnimationFrame(handle);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        updateDimensions();
      });
      observer.observe(container);
    }

    window.addEventListener('resize', updateDimensions);
    return () => {
      cancelAnimationFrame(handle);
      observer?.disconnect();
      window.removeEventListener('resize', updateDimensions);
    };
  }, [updateDimensions, tours.length]);

  // Determine whether scrolling is possible and compute maxIndex
  const canScroll = useMemo(() => {
    if (isMeasured) {
      return maxScroll > 10;
    }
    // Fallback for SSR / test environments (e.g. jsdom where clientWidth is 0)
    return tours.length > 3;
  }, [isMeasured, maxScroll, tours.length]);

  const maxIndex = useMemo(() => {
    if (!canScroll) return 0;
    if (stepSize > 0 && maxScroll > 10) {
      return Math.ceil(maxScroll / stepSize);
    }
    // Fallback when DOM measurement is not available (e.g. jsdom)
    return tours.length > 3 ? tours.length - 1 : 0;
  }, [canScroll, stepSize, maxScroll, tours.length]);

  // Tab visibility: pause autoplay when tab hidden
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        setIsHovered(true);
      } else {
        setIsHovered(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Navigation handlers
  // When reaching the end (maxIndex), handleNext returns to 0 and continues
  const handleNext = useCallback(() => {
    if (!canScroll) return;
    setWithTransition(true);
    setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  }, [canScroll, maxIndex]);

  const handlePrev = useCallback(() => {
    if (!canScroll) return;
    setWithTransition(true);
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, [canScroll]);

  const handleSelectTour = useCallback((targetIndex: number) => {
    if (!canScroll) return;
    setWithTransition(true);
    setCurrentIndex(Math.min(targetIndex, maxIndex));
  }, [canScroll, maxIndex]);

  // Autoplay timer (4.0s): automatically slides, and upon reaching the end, returns to 0 and continues
  useEffect(() => {
    if (!canScroll || isHovered || isFocused || isDragging || prefersReducedMotion) {
      return;
    }

    const timer = setInterval(() => {
      handleNext();
    }, 4000);

    return () => clearInterval(timer);
  }, [canScroll, isHovered, isFocused, isDragging, prefersReducedMotion, handleNext]);

  // Pointer / drag handlers
  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!canScroll) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    dragStartX.current = e.clientX;
    dragOffsetRef.current = 0;
    pointerIdRef.current = e.pointerId ?? 1;
    isDraggingRef.current = true;
    hasDraggedSignificantly.current = false;
    setIsDragging(true);
    setDragOffset(0);

  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    if (e.pointerId !== undefined && pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

    const delta = e.clientX - dragStartX.current;
    if (Math.abs(delta) > 6) {
      if (!hasDraggedSignificantly.current) e.currentTarget.setPointerCapture?.(e.pointerId);
      hasDraggedSignificantly.current = true;
    }
    dragOffsetRef.current = delta;
    setDragOffset(delta);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    if (e.pointerId !== undefined && pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

    try {
      if (pointerIdRef.current !== null) {
        (e.currentTarget as HTMLElement).releasePointerCapture?.(pointerIdRef.current);
      }
    } catch {
      // Ignored
    }
    pointerIdRef.current = null;
    isDraggingRef.current = false;
    setIsDragging(false);

    const delta = dragOffsetRef.current || (e.clientX ? e.clientX - dragStartX.current : 0);
    dragOffsetRef.current = 0;
    setDragOffset(0);

    const threshold = Math.max(40, (stepSize || 300) * 0.12);

    if (delta < -threshold) {
      handleNext();
    } else if (delta > threshold) {
      handlePrev();
    }

    setTimeout(() => {
      hasDraggedSignificantly.current = false;
    }, 80);
  }

  function handlePointerCancel(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    if (e.pointerId !== undefined && pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

    pointerIdRef.current = null;
    isDraggingRef.current = false;
    setIsDragging(false);
    dragOffsetRef.current = 0;
    setDragOffset(0);
    setTimeout(() => {
      hasDraggedSignificantly.current = false;
    }, 80);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!canScroll) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    }
  }

  // Calculate translation offset clamped within boundaries
  const step = stepSize || 360;
  const targetOffset = canScroll
    ? Math.min(currentIndex * step, maxScroll > 0 ? maxScroll : currentIndex * step)
    : 0;

  const visualOffset = canScroll
    ? Math.max(0, Math.min(targetOffset - dragOffset, maxScroll > 0 ? maxScroll + 40 : 9999))
    : 0;

  const transitionStyle = !withTransition || isDragging || prefersReducedMotion
    ? 'none'
    : 'transform 550ms cubic-bezier(0.25, 1, 0.5, 1)';

  // Active clamped index for pagination indicators
  const activeSlideIndex = Math.min(currentIndex, maxIndex);

  return (
    <div className="@container relative">
      <div
        ref={containerRef}
        id={carouselId}
        role="region"
        aria-roledescription="carousel"
        aria-label="Tour trải nghiệm bản địa"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setIsFocused(false);
          }
        }}
        onClickCapture={event => {
          if (hasDraggedSignificantly.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className="relative w-full overflow-hidden select-none touch-pan-y focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#103B39] focus-visible:ring-offset-4 rounded-3xl cursor-grab active:cursor-grabbing py-2 px-1"
      >
        <div
          ref={trackRef}
          style={{
            transform: `translateX(-${visualOffset}px)`,
            transition: transitionStyle,
          }}
          className="flex gap-4 will-change-transform"
        >
          {tours.map((tour, idx) => (
            <div key={tour.tourId} role="group" aria-roledescription="slide" aria-label={`${idx + 1} / ${tours.length}`}
              className="flex min-w-0 shrink-0 basis-[88%] @min-[560px]:basis-[calc((100%-1rem)/2)] @min-[880px]:basis-[calc((100%-2rem)/3)]">
              <article className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-brand-border bg-white">
                <div className="relative aspect-[16/9] overflow-hidden bg-soft-accent">
                  <TourThumbnail title={tour.title} url={tour.thumbnailUrl} />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="mb-2 text-xs font-semibold text-text-secondary">{[tour.destinations.join(', '), `${tour.durationDays} ngày`].filter(Boolean).join(' · ')}</p>
                  <h3 className="text-lg font-bold leading-snug tracking-tight text-text-primary">
                    <Link href={`${ROUTES.tours}/${encodeURIComponent(tour.tourId)}`} draggable={false}
                      className="after:absolute after:inset-0 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
                      {tour.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm text-text-secondary">{tour.operatorName}</p>
                  <div className="mt-auto flex items-end justify-between gap-2 pt-5">
                    <p className="text-sm text-text-secondary">Từ <strong className="text-lg font-extrabold text-primary">{tour.currency === 'VND' ? formatVndPrice(tour.basePrice) : `${tour.basePrice.toLocaleString('vi-VN')} ${tour.currency}`}</strong></p>
                    <span aria-hidden="true" className="text-xl text-primary">↗</span>
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>
      </div>

      {/* Subtle Floating Navigation Chevrons: Automatically disappear when no more cards in that direction */}
      {canScroll && (
        <>
          {currentIndex > 0 && (
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Tour trước đó"
              className="flex absolute -left-3 sm:-left-5 lg:-left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white text-slate-800 border border-slate-200/90 shadow-md items-center justify-center transition hover:scale-110 active:scale-95 cursor-pointer hover:border-[#103B39] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#103B39]"
            >
              <span aria-hidden="true">‹</span>
            </button>
          )}
          {currentIndex < maxIndex && (
            <button
              type="button"
              onClick={handleNext}
              aria-label="Tour tiếp theo"
              className="flex absolute -right-3 sm:-right-5 lg:-right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white text-slate-800 border border-slate-200/90 shadow-md items-center justify-center transition hover:scale-110 active:scale-95 cursor-pointer hover:border-[#103B39] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#103B39]"
            >
              <span aria-hidden="true">›</span>
            </button>
          )}
        </>
      )}

      {/* Subtle Pagination Indicators */}
      {canScroll && (
        <div className="mt-8 flex items-center justify-center gap-1.5" role="tablist" aria-label="Các trang tour">
          {Array.from({ length: maxIndex + 1 }).map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={activeSlideIndex === i}
              aria-label={`Trang tour ${i + 1} / ${maxIndex + 1}`}
              onClick={() => handleSelectTour(i)}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                activeSlideIndex === i
                  ? 'w-6 bg-[#103B39]'
                  : 'w-1.5 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

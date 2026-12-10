'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { ActionButton } from '@/components/ui/ActionButton';

import { fetchPoiRecommendations } from '../services/poiApi';
import type { PoiCityOption, PoiRecommendation } from '../types/poi';
import { getPoiCategoryLabel } from '../utils/poiCategoryVisuals';
import { formatTodayHours } from '../utils/poiPresentation';
import { PoiImage } from './PoiImage';

/** How far from the city centre the AI looks, and how many picks it returns. */
const RECOMMENDATION_RADIUS_KM = 30;
const RECOMMENDATION_LIMIT = 10;
const RECOMMENDATION_PREVIEW_COUNT = 4;

interface PoiRecommendationsSectionProps {
  city: PoiCityOption;
  accessToken?: string;
}

/**
 * AI picks for a signed-in Traveler in the chosen city, ranked from the traveler's interests with the
 * backend's own reason for each place. Nothing is shown while loading fails or the AI has no picks:
 * the ranked list below is the fallback.
 */
export function PoiRecommendationsSection({ city, accessToken }: PoiRecommendationsSectionProps) {
  const [items, setItems] = useState<PoiRecommendation[] | null>(null);
  const [loadedCity, setLoadedCity] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchPoiRecommendations(
      {
        latitude: city.centerLatitude,
        longitude: city.centerLongitude,
        radiusKm: RECOMMENDATION_RADIUS_KM,
        limit: RECOMMENDATION_LIMIT,
      },
      { accessToken, signal: controller.signal },
    )
      .then((picks) => {
        setItems(picks);
        setLoadedCity(city.city);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') return;
        setItems([]);
        setLoadedCity(city.city);
      });

    return () => controller.abort();
  }, [city.city, city.centerLatitude, city.centerLongitude, accessToken]);

  if (loadedCity !== city.city) {
    return (
      <p role="status" className="mb-4 text-xs font-bold text-[#103B39]">
        Đang chọn địa điểm hợp với bạn…
      </p>
    );
  }
  if (!items || items.length === 0) return null;

  const remainingCount = items.length - RECOMMENDATION_PREVIEW_COUNT;
  const visibleItems = isExpanded ? items : items.slice(0, RECOMMENDATION_PREVIEW_COUNT);

  return (
    <section
      aria-labelledby="poi-ai-picks-heading"
      className="mb-5 rounded-2xl border border-[#B2D6C4] bg-[#F1F6F3] p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id="poi-ai-picks-heading" className="text-base font-black text-[#103B39]">
            Gợi ý dành cho bạn
          </h2>
          <p className="mt-0.5 text-xs text-[#5B6E69]">
            Chọn theo sở thích của bạn tại {city.city}.
          </p>
        </div>
        {remainingCount > 0 ? (
          <ActionButton
            type="button"
            variant="outline"
            aria-expanded={isExpanded}
            aria-controls="poi-ai-picks-list"
            onClick={() => setIsExpanded((expanded) => !expanded)}
            className="shrink-0 cursor-pointer"
          >
            {isExpanded ? 'Thu gọn' : `Xem thêm (${remainingCount})`}
          </ActionButton>
        ) : null}
      </div>
      <ol id="poi-ai-picks-list" className="mt-3 grid gap-3 md:grid-cols-2">
        {visibleItems.map((item, index) => (
          <li key={item.poiId}>
            <RecommendationCard item={item} rank={index + 1} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function RecommendationCard({ item, rank }: { item: PoiRecommendation; rank: number }) {
  const hours = formatTodayHours(item.todayOpeningHours);
  return (
    <article
      data-testid={`poi-recommendation-${item.poiId}`}
      className="flex gap-3 rounded-xl border border-[#DCE2DD] bg-white p-3"
    >
      <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-lg">
        <PoiImage
          src={item.thumbnailUrl}
          alt={item.name}
          categoryName={getPoiCategoryLabel(item.categoryName)}
          className="h-full w-full object-cover"
        />
        <span
          aria-label={`Hạng ${rank}`}
          className="absolute left-1.5 top-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#103B39] px-1 text-xs font-black text-white"
        >
          {rank}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-1 text-sm font-black text-[#1C2928]">
          <Link href={`/pois/${item.poiId}`} className="hover:underline">
            {item.name}
          </Link>
        </h3>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-semibold text-[#4A5D58]">
          <span>{getPoiCategoryLabel(item.categoryName)}</span>
          {item.averageRating !== null ? <span>★ {item.averageRating.toFixed(1)}</span> : null}
          <span className={item.isOpenNow ? 'text-[#0F6B4F]' : 'text-[#7A3E34]'}>
            {item.isOpenNow ? '● Đang mở cửa' : '○ Đã đóng'}
          </span>
          {hours ? <span>{hours}</span> : null}
        </p>
        {item.recommendationReason ? (
          <p className="mt-1 line-clamp-2 text-xs text-[#1C2928]">{item.recommendationReason}</p>
        ) : null}
      </div>
    </article>
  );
}

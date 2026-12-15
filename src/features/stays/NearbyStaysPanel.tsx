'use client';

import Link from 'next/link';

import {
  TRAVEL_SERVICE_BTN_PRIMARY,
  TRAVEL_SERVICE_BTN_SECONDARY,
  TravelServiceStatusBadge,
} from '@/features/commercial-services/TravelServiceCatalogUi';
import { TravelServiceCoverImage } from '@/features/commercial-services/TravelServiceCoverImage';
import {
  DistanceBadge,
  NearbyActiveHeader,
  NearbyLocationPrompt,
} from '@/features/commercial-services/NearbyLocationUi';
import { NEARBY_MAX_RADIUS_KM, type NearbyStatus } from '@/features/commercial-services/nearbyLocation';
import { resolvePoiCoverImage } from '@/lib/poiPhotoFallback';

import type { RankedStay } from './stayNearby';

export function NearbyStaysPanel({
  status,
  suggestions,
  loading,
  itineraryId,
  onLocate,
  onClear,
}: {
  status: NearbyStatus;
  suggestions: RankedStay[];
  loading: boolean;
  itineraryId?: number;
  onLocate: () => void;
  onClear: () => void;
}) {
  if (status !== 'active') {
    return (
      <NearbyLocationPrompt
        status={status}
        title="Gợi ý nơi ở gần bạn"
        description="Bật vị trí để sắp xếp nơi ở từ gần đến xa và xem các cơ sở gần bạn nhất."
        onLocate={onLocate}
      />
    );
  }

  return (
    <NearbyActiveHeader title="Gợi ý gần bạn" onClear={onClear}>
      {loading && suggestions.length === 0 ? (
        <p role="status" className="mt-3 text-sm text-[#5B6E69]">
          Đang tìm nơi ở gần bạn…
        </p>
      ) : suggestions.length === 0 ? (
        <p className="mt-3 text-sm text-[#5B6E69]">
          Chưa có cơ sở lưu trú nào trong bán kính {NEARBY_MAX_RADIUS_KM} km quanh bạn. Hãy tìm theo khu vực bạn sắp
          đến.
        </p>
      ) : (
        <ul aria-label="Nơi ở gần bạn" className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {suggestions.map(({ facility, distanceKm }) => {
            const href = `/stays/${facility.poiId}${itineraryId ? `?itineraryId=${itineraryId}` : ''}`;
            const accepting = facility.acceptingRequests;
            return (
              <li
                key={facility.poiId}
                className="flex gap-3 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-3 transition hover:border-[#174B4A]/40"
              >
                <Link
                  href={href}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="block h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#E8F0EA]"
                >
                  <TravelServiceCoverImage
                    imageUrl={resolvePoiCoverImage(facility.name, facility.address, facility.imageUrl)}
                    alt={facility.name}
                    fallbackIcon="hotel"
                    iconClassName="text-[24px]"
                  />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link
                    href={href}
                    className="line-clamp-2 text-sm font-extrabold text-[#1C2928] hover:text-[#174B4A]"
                  >
                    {facility.name}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <DistanceBadge distanceKm={distanceKm} />
                    <TravelServiceStatusBadge
                      open={accepting}
                      label={accepting ? 'Đang nhận yêu cầu' : 'Chưa mở nhận yêu cầu'}
                    />
                  </div>
                  <Link
                    href={href}
                    className={`${accepting ? TRAVEL_SERVICE_BTN_PRIMARY : TRAVEL_SERVICE_BTN_SECONDARY} mt-2 self-start !px-3 !py-1.5 !text-xs`}
                  >
                    {accepting ? 'Gửi yêu cầu' : 'Xem thông tin'}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </NearbyActiveHeader>
  );
}

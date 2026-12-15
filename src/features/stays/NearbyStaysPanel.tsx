'use client';

import Link from 'next/link';

import {
  TRAVEL_SERVICE_BTN_PRIMARY,
  TRAVEL_SERVICE_BTN_SECONDARY,
  TRAVEL_SERVICE_SURFACE_CARD,
  TravelServiceStatusBadge,
} from '@/features/commercial-services/TravelServiceCatalogUi';
import { TravelServiceCoverImage } from '@/features/commercial-services/TravelServiceCoverImage';
import { resolvePoiCoverImage } from '@/lib/poiPhotoFallback';

import { formatStayDistance, type GeoFailure, type RankedStay } from './stayNearby';

export type NearbyStatus = 'idle' | 'locating' | 'active' | GeoFailure;

const FAILURE_TEXT: Record<GeoFailure, string> = {
  unsupported: 'Trình duyệt không hỗ trợ định vị. Bạn vẫn có thể tìm nơi ở theo tên hoặc khu vực.',
  denied: 'Quyền vị trí đang tắt. Hãy cho phép vị trí trong trình duyệt rồi thử lại, hoặc tìm theo khu vực.',
  unavailable: 'Chưa xác định được vị trí của bạn. Vui lòng thử lại sau ít phút.',
};

/** Distance pill shown on stay cards once location is on. */
export function StayDistanceBadge({ distanceKm }: { distanceKm: number | null }) {
  if (distanceKm === null) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#C2D6CC] bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#174B4A]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        near_me
      </span>
      Cách bạn {formatStayDistance(distanceKm)}
    </span>
  );
}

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
    const failure = status !== 'idle' && status !== 'locating' ? FAILURE_TEXT[status] : null;
    return (
      <section
        aria-labelledby="nearby-stays-title"
        className={`${TRAVEL_SERVICE_SURFACE_CARD} mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C2D6CC] bg-[#E8F0EA] text-[#174B4A]">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              near_me
            </span>
          </span>
          <div>
            <h2 id="nearby-stays-title" className="text-base font-extrabold text-[#1C2928]">
              Gợi ý nơi ở gần bạn
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#5B6E69]">
              Bật vị trí để sắp xếp nơi ở từ gần đến xa và xem các cơ sở gần bạn nhất. Vị trí chỉ dùng trên trình
              duyệt này và không được lưu lại.
            </p>
            {failure ? (
              <p role="status" className="mt-2 text-xs font-semibold text-[#995436]">
                {failure}
              </p>
            ) : null}
          </div>
        </div>
        {status !== 'unsupported' ? (
          <button
            type="button"
            onClick={onLocate}
            disabled={status === 'locating'}
            className={`${TRAVEL_SERVICE_BTN_PRIMARY} shrink-0`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              my_location
            </span>
            {status === 'locating' ? 'Đang xác định vị trí…' : failure ? 'Thử lại' : 'Dùng vị trí của tôi'}
          </button>
        ) : null}
      </section>
    );
  }

  return (
    <section aria-labelledby="nearby-stays-title" className={`${TRAVEL_SERVICE_SURFACE_CARD} mt-6 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#174B4A]" aria-hidden="true">
            near_me
          </span>
          <h2 id="nearby-stays-title" className="text-base font-extrabold text-[#1C2928]">
            Gợi ý gần bạn
          </h2>
        </div>
        <button type="button" onClick={onClear} className="text-xs font-bold text-[#174B4A] hover:underline">
          Tắt vị trí
        </button>
      </div>

      {loading && suggestions.length === 0 ? (
        <p role="status" className="mt-3 text-sm text-[#5B6E69]">
          Đang tìm nơi ở gần bạn…
        </p>
      ) : suggestions.length === 0 ? (
        <p className="mt-3 text-sm text-[#5B6E69]">
          Chưa có cơ sở lưu trú nào trong bán kính 25 km quanh bạn. Hãy tìm theo khu vực bạn sắp đến.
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
                    <StayDistanceBadge distanceKm={distanceKm} />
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
    </section>
  );
}

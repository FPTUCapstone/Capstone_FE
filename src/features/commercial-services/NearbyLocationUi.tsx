'use client';

import type { ReactNode } from 'react';

import { TRAVEL_SERVICE_BTN_PRIMARY, TRAVEL_SERVICE_SURFACE_CARD, TravelServiceFilterChip } from './TravelServiceCatalogUi';
import { formatDistanceKm, type GeoFailure, type NearbyStatus } from './nearbyLocation';

const FAILURE_TEXT: Record<GeoFailure, string> = {
  unsupported: 'Trình duyệt không hỗ trợ định vị. Bạn vẫn có thể tìm theo tên hoặc khu vực.',
  denied: 'Quyền vị trí đang tắt. Hãy cho phép vị trí trong trình duyệt rồi thử lại, hoặc tìm theo khu vực.',
  unavailable: 'Chưa xác định được vị trí của bạn. Vui lòng thử lại sau ít phút.',
};

export const NEARBY_PRIVACY_NOTE = 'Vị trí chỉ dùng để tính khoảng cách và không được lưu lại.';

/** "Cách bạn 1,2 km" pill for cards once location is on. */
export function DistanceBadge({ distanceKm }: { distanceKm: number | null | undefined }) {
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distanceKm)) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#C2D6CC] bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#174B4A]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        near_me
      </span>
      Cách bạn {formatDistanceKm(distanceKm)}
    </span>
  );
}

/** Invitation to turn location on, with the failure reason and a retry when it did not work. */
export function NearbyLocationPrompt({
  status,
  title,
  description,
  onLocate,
}: {
  status: Exclude<NearbyStatus, 'active'>;
  title: string;
  description: string;
  onLocate: () => void;
}) {
  const failure = status !== 'idle' && status !== 'locating' ? FAILURE_TEXT[status] : null;
  return (
    <section
      aria-labelledby="nearby-title"
      className={`${TRAVEL_SERVICE_SURFACE_CARD} mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C2D6CC] bg-[#E8F0EA] text-[#174B4A]">
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            near_me
          </span>
        </span>
        <div>
          <h2 id="nearby-title" className="text-base font-extrabold text-[#1C2928]">
            {title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#5B6E69]">
            {description} {NEARBY_PRIVACY_NOTE}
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

/** Header of the active "Gần bạn" section: title, optional content and the switch-off action. */
export function NearbyActiveHeader({
  title,
  onClear,
  children,
}: {
  title: string;
  onClear: () => void;
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby="nearby-title" className={`${TRAVEL_SERVICE_SURFACE_CARD} mt-6 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#174B4A]" aria-hidden="true">
            near_me
          </span>
          <h2 id="nearby-title" className="text-base font-extrabold text-[#1C2928]">
            {title}
          </h2>
        </div>
        <button type="button" onClick={onClear} className="text-xs font-bold text-[#174B4A] hover:underline">
          Tắt vị trí
        </button>
      </div>
      {children}
    </section>
  );
}

/** Radius chips; an `'all'` option renders as "Mọi khoảng cách". */
export function NearbyRadiusChips<T extends number | 'all'>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Lọc theo khoảng cách"
      className="flex flex-wrap items-center gap-1.5 sm:not-last:border-r sm:not-last:border-[#DCE2DD] sm:not-last:pr-3"
    >
      <span className="inline-flex items-center gap-1 text-[#5B6E69]" aria-hidden="true">
        <span className="material-symbols-outlined text-[15px]">near_me</span>
        Bán kính
      </span>
      {options.map((option) => (
        <TravelServiceFilterChip key={String(option)} pressed={value === option} onClick={() => onChange(option)}>
          {option === 'all' ? 'Mọi khoảng cách' : `Trong ${option} km`}
        </TravelServiceFilterChip>
      ))}
    </div>
  );
}

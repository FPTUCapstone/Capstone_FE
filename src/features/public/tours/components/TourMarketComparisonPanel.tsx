'use client';

import { useMemo, useState } from 'react';

import type {
  ExternalTourSearchLinkDto,
  TourMarketPriceReferenceDto,
} from '../types/marketPrice';
import {
  buildFallbackQuickSearchLinks,
  describePositionHeadline,
  describeReferenceDelta,
  formatObservedDate,
  isSafeExternalHttpUrl,
  recalculateMarketComparison,
} from '../utils/tourMarketComparison';
import { formatVndPrice } from '../utils/tourQuery';

interface TourMarketComparisonPanelProps {
  tourTitle: string;
  destinations: string[];
  durationDays: number;
  tripMatePrice: number;
  tripMatePriceLabel?: string;
  tripMateInclusions?: string[];
  references: TourMarketPriceReferenceDto[];
  quickSearchLinks?: ExternalTourSearchLinkDto[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  compact?: boolean;
}

type SortBasis = 'total' | 'perDay';

const TONE_BANNER: Record<'cheaper' | 'similar' | 'higher' | 'empty', string> = {
  cheaper: 'border-[#B9D9C8] bg-[#E8F0EA]/75 text-[#103B39]',
  similar: 'border-[#DCE2DD] bg-[#FBF9F4] text-[#1C2928]',
  higher: 'border-amber-200 bg-[#FEF3E2]/80 text-[#7A3F21]',
  empty: 'border-[#DCE2DD] bg-[#FBF9F4] text-[#384945]',
};

const DELTA_PILL: Record<'cheaper' | 'similar' | 'higher', string> = {
  cheaper: 'bg-[#E8F0EA] text-[#103B39] border-[#C2D6CC]',
  similar: 'bg-slate-100 text-slate-700 border-slate-200',
  higher: 'bg-[#FEF3E2] text-[#995436] border-amber-200',
};

export function TourMarketComparisonPanel({
  tourTitle,
  destinations,
  durationDays,
  tripMatePrice,
  tripMatePriceLabel = 'Giá trên TripMate',
  tripMateInclusions,
  references,
  quickSearchLinks,
  loading = false,
  error = null,
  onRetry,
  compact = false,
}: TourMarketComparisonPanelProps) {
  const [sortBasis, setSortBasis] = useState<SortBasis>('total');

  const effectiveLinks =
    quickSearchLinks && quickSearchLinks.length > 0
      ? quickSearchLinks.filter((item) => isSafeExternalHttpUrl(item.searchUrl))
      : buildFallbackQuickSearchLinks(tourTitle, destinations);

  const computed = useMemo(
    () => recalculateMarketComparison(tripMatePrice, durationDays, references),
    [tripMatePrice, durationDays, references],
  );
  const { summary } = computed;
  const headline = describePositionHeadline(summary);

  const sortedReferences = useMemo(() => {
    const list = [...computed.references];
    if (sortBasis === 'perDay') {
      list.sort((a, b) => a.pricePerDay - b.pricePerDay || a.priceVnd - b.priceVnd);
    } else {
      list.sort((a, b) => a.priceVnd - b.priceVnd || a.pricePerDay - b.pricePerDay);
    }
    return list;
  }, [computed.references, sortBasis]);

  const lowestOverallPrice =
    sortedReferences.length > 0
      ? Math.min(computed.tripMatePrice, ...sortedReferences.map((item) => item.priceVnd))
      : computed.tripMatePrice;

  const lowestOverallPerDay =
    sortedReferences.length > 0
      ? Math.min(computed.tripMatePricePerDay, ...sortedReferences.map((item) => item.pricePerDay))
      : computed.tripMatePricePerDay;

  const isTripMateBest =
    sortBasis === 'perDay'
      ? computed.tripMatePricePerDay <= lowestOverallPerDay
      : computed.tripMatePrice <= lowestOverallPrice;

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="space-y-3 py-2">
        <div className="h-16 animate-pulse rounded-2xl bg-[#E8F0EA]/60" />
        <div className="h-28 animate-pulse rounded-2xl bg-[#F3F5F3]" />
        <p className="text-xs font-medium text-[#5B6E69]">Đang tải dữ liệu so sánh giá với các nơi bán tour khác…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FEF3E2]/80 px-4 py-3 text-xs text-[#7A3F21]"
        >
          <span>{error} Bạn vẫn có thể tự tra cứu trực tiếp trên các nền tảng bên dưới.</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1 font-bold text-[#7A3F21] transition hover:bg-amber-50"
            >
              Thử tải lại
            </button>
          )}
        </div>
      )}

      {/* Summary Banner */}
      <div className={`rounded-2xl border p-4 ${TONE_BANNER[headline.tone]}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-extrabold">{headline.headline}</p>
            <p className="text-xs opacity-90">{headline.detail}</p>
          </div>
          {summary.lastObservedAtUtc && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-current/15 bg-white/80 px-2.5 py-1 text-[11px] font-semibold">
              <span className="material-symbols-outlined text-xs" aria-hidden="true">
                schedule
              </span>
              Cập nhật {formatObservedDate(summary.lastObservedAtUtc)}
            </span>
          )}
        </div>

        {/* Key Price Strip */}
        {summary.referenceCount > 0 && (
          <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[#C2D6CC] bg-white p-3">
              <dt className="text-[11px] font-semibold text-[#5B6E69]">{tripMatePriceLabel}</dt>
              <dd className="mt-0.5 text-base font-black text-[#174B4A]">{formatVndPrice(computed.tripMatePrice)}</dd>
              <dd className="text-[11px] text-[#5B6E69]">{formatVndPrice(computed.tripMatePricePerDay)} / ngày</dd>
            </div>
            <div className="rounded-xl border border-[#DCE2DD] bg-white p-3">
              <dt className="text-[11px] font-semibold text-[#5B6E69]">Thấp nhất ở nơi khác</dt>
              <dd className="mt-0.5 text-base font-black text-[#1C2928]">
                {summary.lowestExternalPrice !== null ? formatVndPrice(summary.lowestExternalPrice) : '—'}
              </dd>
              <dd className="text-[11px] text-[#5B6E69]">
                {summary.lowestExternalPricePerDay !== null
                  ? `${formatVndPrice(summary.lowestExternalPricePerDay)} / ngày`
                  : ''}
              </dd>
            </div>
            <div className="rounded-xl border border-[#DCE2DD] bg-white p-3">
              <dt className="text-[11px] font-semibold text-[#5B6E69]">Trung bình nơi khác</dt>
              <dd className="mt-0.5 text-base font-black text-[#1C2928]">
                {summary.averageExternalPrice !== null ? formatVndPrice(summary.averageExternalPrice) : '—'}
              </dd>
              <dd className="text-[11px] text-[#5B6E69]">Từ {summary.referenceCount} nguồn đối chiếu</dd>
            </div>
            <div className="rounded-xl border border-[#DCE2DD] bg-white p-3">
              <dt className="text-[11px] font-semibold text-[#5B6E69]">Cao nhất ở nơi khác</dt>
              <dd className="mt-0.5 text-base font-black text-[#1C2928]">
                {summary.highestExternalPrice !== null ? formatVndPrice(summary.highestExternalPrice) : '—'}
              </dd>
              <dd className="text-[11px] text-[#5B6E69]">Theo giá ghi nhận</dd>
            </div>
          </dl>
        )}
      </div>

      {/* Sort Controls (when 2+ external sources exist) */}
      {sortedReferences.length >= 2 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#5B6E69]">
            Đối chiếu {sortedReferences.length} nơi bán tour khác với TripMate
          </span>
          <div role="group" aria-label="Tiêu chí sắp xếp giá đối chiếu" className="inline-flex rounded-xl border border-[#DCE2DD] bg-[#F7F8F6] p-0.5">
            <button
              type="button"
              aria-pressed={sortBasis === 'total'}
              onClick={() => setSortBasis('total')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                sortBasis === 'total'
                  ? 'bg-white text-[#103B39] shadow-2xs'
                  : 'text-[#5B6E69] hover:text-[#1C2928]'
              }`}
            >
              Theo tổng giá
            </button>
            <button
              type="button"
              aria-pressed={sortBasis === 'perDay'}
              onClick={() => setSortBasis('perDay')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                sortBasis === 'perDay'
                  ? 'bg-white text-[#103B39] shadow-2xs'
                  : 'text-[#5B6E69] hover:text-[#1C2928]'
              }`}
            >
              Theo giá / ngày
            </button>
          </div>
        </div>
      )}

      {/* Flexible Responsive Comparison List: Cards on mobile, aligned 12-col table on md+ */}
      {sortedReferences.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white">
          {/* Desktop column header */}
          <div
            aria-hidden="true"
            className="hidden border-b border-[#DCE2DD] bg-[#F7F8F6] px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-[#5B6E69] md:grid md:grid-cols-12 md:gap-3"
          >
            <span className="md:col-span-3">Nơi bán tour</span>
            <span className="md:col-span-4">Gói tour đối chiếu</span>
            <span className="text-right md:col-span-2">Giá tham khảo</span>
            <span className="md:col-span-2">So với TripMate</span>
            <span className="text-right md:col-span-1">Nguồn</span>
          </div>

          <ul role="list" className="divide-y divide-[#ECEEEB]">
            {/* Highlighted TripMate baseline item */}
            <li className="bg-[#E8F0EA]/45 p-4 md:grid md:grid-cols-12 md:items-start md:gap-3">
              <div className="flex items-start justify-between gap-2 md:col-span-3 md:block">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-black text-[#103B39]">TripMate</span>
                    <span className="rounded-md bg-[#174B4A] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      Đang xem
                    </span>
                    {isTripMateBest && (
                      <span className="rounded-md bg-[#0E9F6E] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        Thấp nhất
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#5B6E69]">{durationDays} ngày</p>
                </div>
                <div className="text-right md:hidden">
                  <p className="text-base font-black text-[#103B39]">{formatVndPrice(computed.tripMatePrice)}</p>
                  <p className="text-[11px] text-[#5B6E69]">{formatVndPrice(computed.tripMatePricePerDay)} / ngày</p>
                </div>
              </div>

              <div className="mt-2 md:col-span-4 md:mt-0">
                <p className="text-xs font-bold text-[#1C2928] sm:text-sm">{tourTitle}</p>
                {!compact && tripMateInclusions && tripMateInclusions.length > 0 && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#5B6E69]">
                    Bao gồm: {tripMateInclusions.slice(0, 4).join(' • ')}
                  </p>
                )}
              </div>

              <div className="hidden text-right md:col-span-2 md:block">
                <p className="text-sm font-black text-[#103B39] lg:text-base">
                  {formatVndPrice(computed.tripMatePrice)}
                </p>
                <p className="text-[11px] text-[#5B6E69]">
                  {formatVndPrice(computed.tripMatePricePerDay)} / ngày
                </p>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 md:col-span-3 md:mt-0 md:grid md:grid-cols-3 md:items-start">
                <div className="md:col-span-2">
                  <span className="inline-flex rounded-lg border border-[#C2D6CC] bg-white px-2 py-1 text-[11px] font-bold text-[#174B4A]">
                    Mốc đối chiếu
                  </span>
                </div>
                <div className="text-right md:col-span-1">
                  <span className="text-[11px] font-semibold text-[#174B4A]">Giá trực tiếp</span>
                </div>
              </div>
            </li>

            {/* External sellers */}
            {sortedReferences.map((ref) => {
              const delta = describeReferenceDelta(ref.priceDiffVnd, ref.priceDiffPercent);
              const isExternalBest =
                sortBasis === 'perDay'
                  ? ref.pricePerDay === lowestOverallPerDay && ref.pricePerDay < computed.tripMatePricePerDay
                  : ref.priceVnd === lowestOverallPrice && ref.priceVnd < computed.tripMatePrice;
              const safeUrl = isSafeExternalHttpUrl(ref.externalUrl);

              return (
                <li
                  key={ref.referenceId}
                  className="p-4 transition hover:bg-[#FBF9F4]/80 md:grid md:grid-cols-12 md:items-start md:gap-3"
                >
                  <div className="flex items-start justify-between gap-2 md:col-span-3 md:block">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#1C2928]">{ref.sourceName}</span>
                        {isExternalBest && (
                          <span className="rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            Thấp nhất
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[#5B6E69]">
                        {ref.durationDays} ngày · Ghi nhận {formatObservedDate(ref.observedAtUtc)}
                      </p>
                    </div>
                    <div className="text-right md:hidden">
                      <p className="text-base font-black text-[#1C2928]">{formatVndPrice(ref.priceVnd)}</p>
                      <p className="text-[11px] text-[#5B6E69]">{formatVndPrice(ref.pricePerDay)} / ngày</p>
                    </div>
                  </div>

                  <div className="mt-2 md:col-span-4 md:mt-0">
                    <p className="text-xs font-semibold text-[#1C2928] sm:text-sm">{ref.externalTourTitle}</p>
                    {ref.inclusionsSummary && (
                      <p className="mt-1 text-[11px] text-[#5B6E69]">
                        <strong className="font-semibold text-[#384945]">Bao gồm:</strong> {ref.inclusionsSummary}
                      </p>
                    )}
                    {ref.notes && (
                      <p className="mt-0.5 text-[11px] italic text-[#5B6E69]">{ref.notes}</p>
                    )}
                  </div>

                  <div className="hidden text-right md:col-span-2 md:block">
                    <p className="text-sm font-black text-[#1C2928] lg:text-base">
                      {formatVndPrice(ref.priceVnd)}
                    </p>
                    <p className="text-[11px] text-[#5B6E69]">
                      {formatVndPrice(ref.pricePerDay)} / ngày
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 md:col-span-3 md:mt-0 md:grid md:grid-cols-3 md:items-start">
                    <div className="md:col-span-2">
                      <span
                        className={`inline-flex rounded-lg border px-2 py-1 text-[11px] font-bold ${DELTA_PILL[delta.tone]}`}
                      >
                        {delta.label}
                      </span>
                    </div>
                    <div className="text-right md:col-span-1">
                      {safeUrl ? (
                        <a
                          href={ref.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Xem gói tour tham khảo trên ${ref.sourceName}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#C2D6CC] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
                        >
                          <span>Xem</span>
                          <span className="material-symbols-outlined text-xs" aria-hidden="true">
                            open_in_new
                          </span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#5B6E69]">—</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Quick External Search Links */}
      <div className="rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#1C2928]">
            {sortedReferences.length > 0
              ? 'Tự kiểm tra giá trực tiếp trên các nền tảng khác:'
              : 'Tra cứu nhanh tour tương tự trên các nơi bán khác:'}
          </p>
          <div className="flex flex-wrap gap-2">
            {effectiveLinks.map((link) => (
              <a
                key={link.sourceName}
                href={link.searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-[#C2D6CC] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
              >
                <span>{link.sourceName}</span>
                <span className="material-symbols-outlined text-xs" aria-hidden="true">
                  open_in_new
                </span>
              </a>
            ))}
          </div>
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-[#5B6E69]">
          Lưu ý: Giá ở các nền tảng bên ngoài là mức tham khảo do đội ngũ TripMate ghi nhận tại thời điểm đối chiếu và
          có thể thay đổi theo ngày khởi hành, mã giảm giá hoặc gói dịch vụ đi kèm trên từng sàn.
        </p>
      </div>
    </div>
  );
}

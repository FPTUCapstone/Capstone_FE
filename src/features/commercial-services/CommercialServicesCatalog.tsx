'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import {
  exploreCommercialServices,
  formatVnd,
  PRICE_UNIT_LABELS,
  RESTAURANT_DIRECT_PAYMENT_NOTICE,
  VEHICLE_DIRECT_PAYMENT_NOTICE,
  type CommercialCategory,
  type CommercialServiceListItem,
} from './commercialServiceApi';
import { TravelServicesTabs } from './TravelServicesTabs';
import { errorText } from '@/lib/vietnameseText';

const SURFACE_CARD =
  'rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)]';
const INPUT_CLASS =
  'block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50';

function AttributeChips({ item }: { item: CommercialServiceListItem }) {
  const attrs = item.attributes ?? {};
  const chips: string[] = [];

  if (item.category === 'Vehicle') {
    if (attrs.transmission) chips.push(`Hộp số: ${String(attrs.transmission)}`);
    if (attrs.seats) chips.push(`${String(attrs.seats)} chỗ`);
    if (attrs.luggageCapacity) chips.push(`Hành lý: ${String(attrs.luggageCapacity)}`);
    if (attrs.licenseRequired === true) chips.push('Cần GPLX hợp lệ');
    else if (typeof attrs.licenseRequired === 'string' && attrs.licenseRequired) {
      chips.push(`GPLX: ${attrs.licenseRequired}`);
    }
  } else if (item.category === 'Restaurant') {
    if (attrs.cuisine) chips.push(String(attrs.cuisine));
    if (attrs.reservationType) chips.push(String(attrs.reservationType));
    if (attrs.servingSize) chips.push(`Phục vụ: ${String(attrs.servingSize)}`);
  }

  if (chips.length === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <span
          key={chip}
          className="inline-flex items-center rounded-full border border-[#DCE2DD] bg-[#F7F8F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B4E4A]"
        >
          {chip}
        </span>
      ))}
    </div>
  );
}

export function CommercialServicesCatalog({ category, itineraryId }: { category: CommercialCategory; itineraryId?: number }) {
  return <CommercialServicesCatalogContent key={category} category={category} itineraryId={itineraryId} />;
}

function CommercialServicesCatalogContent({
  category,
  itineraryId,
}: {
  category: CommercialCategory;
  itineraryId?: number;
}) {
  const isVehicle = category === 'Vehicle';
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<CommercialServiceListItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestSeq = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++requestSeq.current;

    exploreCommercialServices({
      category,
      search: searchTerm,
      page,
      pageSize: 12,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted || seq !== requestSeq.current) return;
        setItems(res.items);
        setTotalPages(res.totalPages);
        setTotalCount(res.totalCount);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted && seq === requestSeq.current) {
          setError(errorText(err, 'Không thể tải danh sách dịch vụ. Vui lòng thử lại.'));
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [category, searchTerm, page]);

  function onSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    changeQuery(searchInput.trim(), 1);
  }

  function changeQuery(search: string, targetPage: number) {
    if (search === searchTerm && targetPage === page) return;
    setError('');
    setLoading(true);
    setSearchTerm(search);
    setPage(targetPage);
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF]">
      <TravelServicesTabs active={category} itineraryId={itineraryId} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section className={`${SURFACE_CARD} overflow-hidden p-6 sm:p-8`}>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A]">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {isVehicle ? 'two_wheeler' : 'restaurant'}
                </span>
                {isVehicle ? 'Thuê phương tiện du lịch' : 'Đặt bàn nhà hàng'}
              </span>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#1C2928] sm:text-3xl">
                {isVehicle
                  ? 'Thuê xe linh hoạt theo lịch trình của bạn'
                  : 'Đặt chỗ trước tại nhà hàng địa phương'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6E69]">
                {isVehicle ? VEHICLE_DIRECT_PAYMENT_NOTICE : RESTAURANT_DIRECT_PAYMENT_NOTICE}
              </p>
            </div>

            <form onSubmit={onSearchSubmit} className="flex w-full gap-2 lg:max-w-md">
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  isVehicle
                    ? 'Tìm xe máy, ô tô, cửa hàng cho thuê...'
                    : 'Tìm tên nhà hàng, món ăn, đối tác...'
                }
                aria-label={isVehicle ? 'Tìm dịch vụ thuê xe' : 'Tìm nhà hàng'}
                className={INPUT_CLASS}
              />
              <button type="submit" className={`${BTN_PRIMARY} shrink-0`}>
                Tìm kiếm
              </button>
            </form>
          </div>
        </section>

        <section className="mt-6">
          <div className="mb-4 flex items-center justify-between text-xs font-semibold text-[#5B6E69]">
            <span>
              {loading
                ? 'Đang tải danh sách dịch vụ...'
                : `Tìm thấy ${totalCount} ${isVehicle ? 'phương tiện' : 'nhà hàng'} đang mở nhận yêu cầu`}
            </span>
            {searchTerm ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  changeQuery('', 1);
                }}
                className="font-bold text-[#174B4A] hover:underline"
              >
                Xóa bộ lọc &ldquo;{searchTerm}&rdquo;
              </button>
            ) : null}
          </div>

          {error ? (
            <div className="rounded-2xl border border-[#FECDD3] bg-[#FDECEF] p-5 text-sm font-semibold text-[#991B1B]">
              {error}
            </div>
          ) : loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-2xl border border-[#DCE2DD] bg-white"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className={`${SURFACE_CARD} p-10 text-center`}>
              <span
                className="material-symbols-outlined text-[40px] text-[#7C8E89]"
                aria-hidden="true"
              >
                {isVehicle ? 'directions_bike' : 'restaurant_menu'}
              </span>
              <h2 className="mt-3 text-base font-bold text-[#1C2928]">
                Chưa có {isVehicle ? 'phương tiện thuê' : 'nhà hàng'} phù hợp
              </h2>
              <p className="mt-1 text-sm text-[#5B6E69]">
                Thử từ khóa khác hoặc quay lại sau khi nhà cung cấp mở thêm lịch trống.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => {
                const detailHref = itineraryId
                  ? `/services/${item.id}?itineraryId=${itineraryId}`
                  : `/services/${item.id}`;
                const unitLabel = PRICE_UNIT_LABELS[item.priceUnit] ?? '';

                return (
                  <article
                    key={item.id}
                    className={`${SURFACE_CARD} flex flex-col overflow-hidden transition hover:border-[#174B4A]/40`}
                  >
                    <div className="relative h-44 overflow-hidden bg-gradient-to-br from-[#E8F0EA] via-[#F2EFE6] to-[#F7F5EF]">
                      {item.coverImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.coverImageUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center text-[#174B4A]">
                          <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                            {isVehicle ? 'two_wheeler' : 'restaurant'}
                          </span>
                          <span className="mt-1 text-xs font-semibold text-[#5B6E69]">
                            {item.providerName}
                          </span>
                        </div>
                      )}
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0]/95 px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
                        Đang mở đặt
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                        {item.providerName}
                      </p>
                      <h2 className="mt-1 line-clamp-2 text-base font-extrabold text-[#1C2928]">
                        {item.name}
                      </h2>
                      {item.fulfilmentLocationLabel ? (
                        <p className="mt-1.5 flex items-center gap-1 text-xs text-[#5B6E69]">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            location_on
                          </span>
                          <span className="line-clamp-1">{item.fulfilmentLocationLabel}</span>
                        </p>
                      ) : null}
                      {item.description ? (
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5B6E69]">
                          {item.description}
                        </p>
                      ) : null}

                      <AttributeChips item={item} />

                      <div className="mt-auto pt-4">
                        <div className="flex items-baseline justify-between border-t border-[#EFF2F0] pt-3">
                          <div>
                            <span className="text-base font-extrabold text-[#174B4A]">
                              {formatVnd(item.priceAmount)}
                            </span>
                            <span className="text-xs font-semibold text-[#5B6E69]">{unitLabel}</span>
                            {isVehicle && item.refundableDepositAmount ? (
                              <p className="text-[11px] font-medium text-[#995436]">
                                Cọc hoàn lại: {formatVnd(item.refundableDepositAmount)}
                              </p>
                            ) : !isVehicle ? (
                              <p className="text-[11px] font-medium text-[#5B6E69]">
                                Ước tính · Thanh toán tại nhà hàng
                              </p>
                            ) : null}
                          </div>

                          <Link href={detailHref} className={BTN_PRIMARY}>
                            {isVehicle ? 'Xem & thuê' : 'Đặt bàn'}
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {totalPages > 1 ? (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => changeQuery(searchTerm, Math.max(1, page - 1))}
                className="rounded-xl border border-[#BFC9C3] bg-white px-4 py-2 text-sm font-bold text-[#1C2928] disabled:opacity-40"
              >
                Trang trước
              </button>
              <span className="text-sm font-semibold text-[#5B6E69]">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => changeQuery(searchTerm, Math.min(totalPages, page + 1))}
                className="rounded-xl border border-[#BFC9C3] bg-white px-4 py-2 text-sm font-bold text-[#1C2928] disabled:opacity-40"
              >
                Trang sau
              </button>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import {
  exploreCommercialServices,
  formatVnd,
  PRICE_UNIT_LABELS,
  RESTAURANT_DIRECT_PAYMENT_NOTICE,
  VEHICLE_DIRECT_PAYMENT_NOTICE,
  type CommercialCategory,
  type CommercialServiceListItem,
} from './commercialServiceApi';
import {
  TRAVEL_SERVICE_BTN_PRIMARY,
  TRAVEL_SERVICE_BTN_SECONDARY,
  TRAVEL_SERVICE_CATALOG_GRID,
  TravelServiceCard,
  TravelServiceCardHeading,
  TravelServiceEmptyState,
  TravelServiceErrorAlert,
  TravelServiceHero,
  TravelServicePage,
  TravelServiceResultsBar,
  TravelServiceSkeletonGrid,
  TravelServiceStatusBadge,
} from './TravelServiceCatalogUi';
import { errorText } from '@/lib/vietnameseText';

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
          className="inline-flex max-w-full break-words items-center rounded-full border border-[#DCE2DD] bg-[#F7F8F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B4E4A]"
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

  function changeQuery(search: string, targetPage: number) {
    if (search === searchTerm && targetPage === page) return;
    setError('');
    setLoading(true);
    setSearchTerm(search);
    setPage(targetPage);
  }

  const kindLabel = isVehicle ? 'phương tiện' : 'nhà hàng';

  return (
    <TravelServicePage active={category} itineraryId={itineraryId}>
      <TravelServiceHero
        icon={isVehicle ? 'two_wheeler' : 'restaurant'}
        kicker={isVehicle ? 'Thuê phương tiện du lịch' : 'Đặt bàn nhà hàng'}
        title={isVehicle ? 'Thuê xe linh hoạt theo lịch trình của bạn' : 'Đặt chỗ trước tại nhà hàng địa phương'}
        description={isVehicle ? VEHICLE_DIRECT_PAYMENT_NOTICE : RESTAURANT_DIRECT_PAYMENT_NOTICE}
        search={{
          id: 'commercial-service-search',
          label: isVehicle ? 'Tìm dịch vụ thuê xe' : 'Tìm nhà hàng',
          placeholder: isVehicle ? 'Tìm xe máy, ô tô, cửa hàng cho thuê...' : 'Tìm tên nhà hàng, món ăn, đối tác...',
          value: searchInput,
          onChange: setSearchInput,
          onSubmit: () => changeQuery(searchInput.trim(), 1),
        }}
      />

      <TravelServiceResultsBar
        summary={loading ? 'Đang tải danh sách dịch vụ...' : `Tìm thấy ${totalCount} ${kindLabel} đang mở nhận yêu cầu`}
      >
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
      </TravelServiceResultsBar>

      {error ? (
        <TravelServiceErrorAlert message={error} />
      ) : loading ? (
        <TravelServiceSkeletonGrid />
      ) : items.length === 0 ? (
        <TravelServiceEmptyState
          icon={isVehicle ? 'directions_bike' : 'restaurant_menu'}
          title={`Chưa có ${isVehicle ? 'phương tiện thuê' : 'nhà hàng'} phù hợp`}
          hint="Thử từ khóa khác hoặc quay lại sau khi nhà cung cấp mở thêm lịch trống."
        />
      ) : (
        <ul className={TRAVEL_SERVICE_CATALOG_GRID}>
          {items.map((item) => {
            const detailHref = itineraryId ? `/services/${item.id}?itineraryId=${itineraryId}` : `/services/${item.id}`;
            const unitLabel = PRICE_UNIT_LABELS[item.priceUnit] ?? '';

            return (
              <TravelServiceCard
                key={item.id}
                href={detailHref}
                imageUrl={item.coverImageUrl}
                imageAlt={item.name}
                fallbackIcon={isVehicle ? 'two_wheeler' : 'restaurant'}
                fallbackLabel={item.providerName}
                badge={<TravelServiceStatusBadge open label="Đang mở đặt" />}
                footer={
                  <>
                    <div className="min-w-0 flex-1">
                      <span className="text-base font-extrabold text-[#174B4A]">{formatVnd(item.priceAmount)}</span>
                      <span className="text-xs font-semibold text-[#5B6E69]">{unitLabel}</span>
                      {isVehicle && item.refundableDepositAmount ? (
                        <p className="text-[11px] font-medium text-[#995436]">
                          Cọc hoàn lại: {formatVnd(item.refundableDepositAmount)}
                        </p>
                      ) : !isVehicle ? (
                        <p className="text-[11px] font-medium text-[#5B6E69]">Ước tính · Thanh toán tại nhà hàng</p>
                      ) : null}
                    </div>
                    <Link href={detailHref} className={`${TRAVEL_SERVICE_BTN_PRIMARY} shrink-0`}>
                      {isVehicle ? 'Xem & thuê' : 'Đặt bàn'}
                    </Link>
                  </>
                }
              >
                <TravelServiceCardHeading
                  href={detailHref}
                  kicker={item.providerName}
                  title={item.name}
                  location={item.fulfilmentLocationLabel}
                  description={item.description}
                />
                <AttributeChips item={item} />
              </TravelServiceCard>
            );
          })}
        </ul>
      )}

      {totalPages > 1 ? (
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => changeQuery(searchTerm, Math.max(1, page - 1))}
            className={`${TRAVEL_SERVICE_BTN_SECONDARY} disabled:opacity-40`}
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
            className={`${TRAVEL_SERVICE_BTN_SECONDARY} disabled:opacity-40`}
          >
            Trang sau
          </button>
        </div>
      ) : null}
    </TravelServicePage>
  );
}

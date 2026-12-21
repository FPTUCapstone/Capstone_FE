'use client';

import Link from 'next/link';
import { serviceHref, type CatalogNavigation } from './catalogNavigation';
import { useEffect, useRef, useState } from 'react';

import {
  exploreCommercialServices,
  formatVnd,
  getNearbyCommercialServices,
  PRICE_UNIT_LABELS,
  RESTAURANT_DIRECT_PAYMENT_NOTICE,
  VEHICLE_DIRECT_PAYMENT_NOTICE,
  type CommercialCategory,
  type CommercialServiceListItem,
  type NearbyCommercialService,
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
} from './TravelServiceCatalogUi';
import { ServiceAvailabilityBadge } from './ServiceAvailabilityBadge';
import { serviceAttributeValue } from './serviceAttributes';
import { DistanceBadge, NearbyActiveHeader, NearbyLocationPrompt, NearbyRadiusChips } from './NearbyLocationUi';
import {
  NEARBY_DEFAULT_RADIUS_KM,
  NEARBY_RADIUS_STEPS_KM,
  requestBrowserPosition,
  type GeoFailure,
  type GeoPoint,
  type NearbyRadiusKm,
  type NearbyStatus,
} from './nearbyLocation';
import { errorText } from '@/lib/vietnameseText';

/** One card, from either the catalog (`/commercial-services`) or the nearby list (`/nearby`). */
interface ServiceCardItem {
  id: number;
  name: string;
  providerName: string;
  priceAmount: number;
  priceUnit: string;
  coverImageUrl: string | null;
  location: string | null;
  description: string | null;
  refundableDepositAmount: number | null;
  distanceKm: number | null;
  catalogItem: CommercialServiceListItem | null;
}

function fromCatalog(item: CommercialServiceListItem): ServiceCardItem {
  return {
    id: item.id,
    name: item.name,
    providerName: item.providerName,
    priceAmount: item.priceAmount,
    priceUnit: item.priceUnit,
    coverImageUrl: item.coverImageUrl,
    location: item.fulfilmentLocationLabel,
    description: item.description,
    refundableDepositAmount: item.refundableDepositAmount,
    distanceKm: null,
    catalogItem: item,
  };
}

function fromNearby(item: NearbyCommercialService): ServiceCardItem {
  return {
    id: item.id,
    name: item.name,
    providerName: item.providerName,
    priceAmount: item.priceAmount,
    priceUnit: item.priceUnit,
    coverImageUrl: item.coverImageUrl,
    location: [item.poiName, item.poiAddress].filter(Boolean).join(' · ') || null,
    description: null,
    refundableDepositAmount: null,
    distanceKm: item.distanceKm,
    catalogItem: null,
  };
}

function AttributeChips({ item }: { item: CommercialServiceListItem }) {
  const attrs = item.attributes ?? {};
  const chips: string[] = [];

  if (item.category === 'Vehicle') {
    if (attrs.transmission) chips.push(`Hộp số: ${serviceAttributeValue('transmission', attrs.transmission)}`);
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

export function CommercialServicesCatalog(props: CatalogNavigation & { category: CommercialCategory }) {
  return <CommercialServicesCatalogContent key={JSON.stringify([props.category, props.initialQuery, props.initialPage])} {...props} />;
}

function CommercialServicesCatalogContent({
  category,
  itineraryId,
  initialQuery = '',
  initialPage = 1,
}: CatalogNavigation & { category: CommercialCategory }) {
  const isVehicle = category === 'Vehicle';
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [page, setPage] = useState(initialPage);
  const [items, setItems] = useState<ServiceCardItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [origin, setOrigin] = useState<GeoPoint>();
  const [nearbyStatus, setNearbyStatus] = useState<NearbyStatus>('idle');
  const [radiusKm, setRadiusKm] = useState<NearbyRadiusKm>(NEARBY_DEFAULT_RADIUS_KM);
  const requestSeq = useRef(0);
  const locateSeq = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++requestSeq.current;

    // With a location the list comes from /nearby (nearest first, no keyword); otherwise the catalog.
    const load = origin
      ? getNearbyCommercialServices({
        latitude: origin.latitude,
        longitude: origin.longitude,
        radiusKm,
        category,
        page,
        pageSize: 12,
        signal: controller.signal,
      }).then((res) => ({ ...res, items: res.items.map(fromNearby) }))
      : exploreCommercialServices({
        category,
        search: searchTerm,
        page,
        pageSize: 12,
        signal: controller.signal,
      }).then((res) => ({ ...res, items: res.items.map(fromCatalog) }));

    load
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
  }, [category, searchTerm, page, origin, radiusKm]);

  function rememberSearch(search: string, targetPage: number) {
    const url = serviceHref({ itineraryId, initialQuery: search, initialPage: targetPage }, category);
    window.history.replaceState(null, '', url + window.location.hash);
  }

  function changeQuery(search: string, targetPage: number) {
    if (search === searchTerm && targetPage === page) return;
    setError('');
    setLoading(true);
    rememberSearch(search, targetPage);
    setSearchTerm(search);
    setPage(targetPage);
  }

  function changePage(target: number) {
    if (target === page) return;
    if (!origin) rememberSearch(searchTerm, target);
    setError('');
    setLoading(true);
    setPage(target);
  }

  function reload(apply: () => void) {
    setError('');
    setLoading(true);
    setPage(1);
    apply();
  }

  async function locate() {
    const attempt = ++locateSeq.current;
    setNearbyStatus('locating');
    try {
      const point = await requestBrowserPosition();
      if (attempt !== locateSeq.current) return;
      setNearbyStatus('active');
      reload(() => setOrigin(point));
    } catch (reason) {
      if (attempt !== locateSeq.current) return;
      setNearbyStatus(reason as GeoFailure);
    }
  }

  function clearLocation() {
    locateSeq.current += 1;
    setNearbyStatus('idle');
    if (!origin) return;
    rememberSearch(searchTerm, 1);
    reload(() => {
      setOrigin(undefined);
      setRadiusKm(NEARBY_DEFAULT_RADIUS_KM);
    });
  }

  function submitSearch() {
    const next = searchInput.trim();
    // /nearby has no keyword filter, so a search goes back to the whole catalog.
    if (origin) {
      locateSeq.current += 1;
      setNearbyStatus('idle');
      setRadiusKm(NEARBY_DEFAULT_RADIUS_KM);
      reload(() => {
        setOrigin(undefined);
        rememberSearch(next, 1);
        setSearchTerm(next);
      });
      return;
    }
    changeQuery(next, 1);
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
          onSubmit: submitSearch,
        }}
      />

      {nearbyStatus === 'active' ? (
        <NearbyActiveHeader title={`${isVehicle ? 'Thuê xe' : 'Nhà hàng'} gần bạn`} onClear={clearLocation}>
          <p className="mt-2 text-sm text-[#5B6E69]">
            Danh sách đang sắp từ gần đến xa trong bán kính {radiusKm} km. Chỉ gồm {kindLabel} có địa điểm cụ thể
            trên bản đồ; tìm theo từ khóa sẽ tắt chế độ này.
          </p>
        </NearbyActiveHeader>
      ) : (
        <NearbyLocationPrompt
          status={nearbyStatus}
          title={isVehicle ? 'Tìm xe cho thuê gần bạn' : 'Tìm nhà hàng gần bạn'}
          description={`Bật vị trí để xem ${kindLabel} quanh bạn, sắp từ gần đến xa.`}
          onLocate={() => void locate()}
        />
      )}

      <TravelServiceResultsBar
        summary={
          loading
            ? 'Đang tải danh sách dịch vụ...'
            : origin
              ? `Tìm thấy ${totalCount} ${kindLabel} trong bán kính ${radiusKm} km`
              : `Tìm thấy ${totalCount} ${kindLabel}`
        }
      >
        {origin ? (
          <NearbyRadiusChips
            options={NEARBY_RADIUS_STEPS_KM}
            value={radiusKm}
            onChange={(next) => {
              if (next !== radiusKm) reload(() => setRadiusKm(next));
            }}
          />
        ) : null}
        {searchTerm && !origin ? (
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
          title={
            origin
              ? `Chưa có ${isVehicle ? 'phương tiện thuê' : 'nhà hàng'} trong bán kính ${radiusKm} km`
              : `Chưa có ${isVehicle ? 'phương tiện thuê' : 'nhà hàng'} phù hợp`
          }
          hint={
            origin
              ? 'Hãy nới rộng bán kính hoặc tắt vị trí để xem toàn bộ danh sách.'
              : 'Thử từ khóa khác hoặc quay lại sau khi nhà cung cấp mở thêm lịch trống.'
          }
        />
      ) : (
        <ul aria-label="Danh sách dịch vụ" className={TRAVEL_SERVICE_CATALOG_GRID}>
          {items.map((item) => {
            const detailHref = serviceHref(origin ? { itineraryId } : { itineraryId, initialQuery: searchTerm, initialPage: page }, item.id);
            const unitLabel = PRICE_UNIT_LABELS[item.priceUnit] ?? '';

            return (
              <TravelServiceCard
                key={item.id}
                href={detailHref}
                imageUrl={item.coverImageUrl}
                imageAlt={item.name}
                fallbackIcon={isVehicle ? 'two_wheeler' : 'restaurant'}
                fallbackLabel={item.providerName}
                badge={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ServiceAvailabilityBadge serviceId={item.id} />
                    <DistanceBadge distanceKm={item.distanceKm} />
                  </div>
                }
                footer={
                  <>
                    <div className="min-w-0 flex-1">
                      <span className="text-base font-extrabold text-[#174B4A]">{formatVnd(item.priceAmount)}</span>
                      <span className="text-xs font-semibold text-[#5B6E69]">{unitLabel}</span>
                      {isVehicle && item.refundableDepositAmount ? (
                        <p className="text-[11px] font-medium text-[#995436]">
                          Cọc xe trả khi nhận, hoàn khi trả: {formatVnd(item.refundableDepositAmount)}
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
                  location={item.location}
                  description={item.description}
                />
                {item.catalogItem ? <AttributeChips item={item.catalogItem} /> : null}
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
            onClick={() => changePage(Math.max(1, page - 1))}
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
            onClick={() => changePage(Math.min(totalPages, page + 1))}
            className={`${TRAVEL_SERVICE_BTN_SECONDARY} disabled:opacity-40`}
          >
            Trang sau
          </button>
        </div>
      ) : null}
    </TravelServicePage>
  );
}

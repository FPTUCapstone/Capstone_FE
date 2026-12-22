'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import {
  TRAVEL_SERVICE_BTN_PRIMARY,
  TRAVEL_SERVICE_BTN_SECONDARY,
  TRAVEL_SERVICE_CATALOG_GRID,
  TRAVEL_SERVICE_CONTAINER,
  TravelServiceCard,
  TravelServiceCardHeading,
  TravelServiceEmptyState,
  TravelServiceErrorAlert,
  TravelServiceFilterChip,
  TravelServiceHero,
  TravelServicePage,
  TravelServiceResultsBar,
  TravelServiceSkeletonGrid,
  TravelServiceStatusBadge,
} from '@/features/commercial-services/TravelServiceCatalogUi';

import { AuthStorage } from '@/features/auth/session/authSession';
import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  canAccessTravelerActions,
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';

import {
  canUseStayStartPoint,
  countStayNights,
  formatStayDate,
  retryKeyForStay,
  STAY_DIRECT_EXCHANGE_NOTICE,
  stayLocationText,
  stayMapsHref,
  stayRequest,
  stayRequestsHref,
  StayRequestError,
  stayStatus,
  todayInVietnam,
  validStayContact,
  type StayFacility,
  type StayInquiry,
} from './stayApi';
import { PriceCompareDialog } from '@/features/price-comparison/PriceCompareDialog';
import { PriceCompareTray } from '@/features/price-comparison/PriceCompareTray';
import { useCompareSelection } from '@/features/price-comparison/useCompareSelection';
import { formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { ClaimStay } from './StayOwnership';
import { TravelerOfferCard } from './TravelerOfferCard';
import { buildStayOfferComparison } from './stayOfferCompare';
import { useStayPages } from './useStayPages';
import { errorText } from '@/lib/vietnameseText';
import { withoutPostcode } from '@/lib/address';
import { resolvePoiCoverImage } from '@/lib/poiPhotoFallback';
import { DistanceBadge, NearbyRadiusChips } from '@/features/commercial-services/NearbyLocationUi';
import {
  requestBrowserPosition,
  type GeoFailure,
  type GeoPoint,
  type NearbyStatus,
} from '@/features/commercial-services/nearbyLocation';
import { NearbyStaysPanel } from './NearbyStaysPanel';
import {
  fetchStaysForNearby,
  pickNearbySuggestions,
  rankStaysByDistance,
  STAY_RADIUS_OPTIONS,
  withinRadius,
  type RankedStay,
  type StayRadius,
} from './stayNearby';

const SURFACE_CARD =
  'rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)]';
const INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-4 py-2.5 text-sm font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#FBF9F4] hover:text-[#174B4A] disabled:cursor-not-allowed disabled:opacity-50';
const BTN_TEAL_SOFT =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] px-3.5 py-2 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#DAE8DF]';
const BTN_COPPER_SOFT =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EECAB7] bg-[#FDF2EC] px-3.5 py-2 text-xs font-bold text-[#995436] transition hover:border-[#B96D4C] hover:bg-[#FBE6D9]';

function AcceptingBadge({ accepting }: { accepting: boolean }) {
  return accepting ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        check_circle
      </span>
      Đang nhận yêu cầu
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#CFD8D4] bg-[#EFF2F0] px-2.5 py-1 text-[11px] font-bold text-[#475955]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        event_busy
      </span>
      Chưa mở nhận yêu cầu
    </span>
  );
}

function InquiryStatusBadge({ status }: { status: StayInquiry['status'] }) {
  if (status === 'Replied') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          mark_chat_read
        </span>
        {stayStatus.Replied}
      </span>
    );
  }
  if (status === 'Declined') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FDECEF] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          cancel
        </span>
        {stayStatus.Declined}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-bold text-[#92400E]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        schedule
      </span>
      {stayStatus.Sent}
    </span>
  );
}

function DirectExchangeNotice() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-[#EECAB7] bg-[#FDF2EC] px-3 py-2 text-[11px] leading-snug text-[#1C2928]">
      <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-[#995436]" aria-hidden="true">
        forum
      </span>
      <p className="font-semibold text-[#995436]">{STAY_DIRECT_EXCHANGE_NOTICE}</p>
    </div>
  );
}

function StayPhotoHeader({
  facility,
  tall = false,
}: {
  facility: StayFacility;
  tall?: boolean;
}) {
  const heightClass = tall ? 'h-48 sm:h-60' : 'h-36';
  const resolvedImage = resolvePoiCoverImage(facility.name, facility.address, facility.imageUrl);
  if (resolvedImage) {
    return (
      <div className={`relative ${heightClass} overflow-hidden bg-[#E8F0EA]`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedImage}
          alt={facility.name}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#102A29]/45 via-transparent to-[#102A29]/25" />
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <AcceptingBadge accepting={facility.acceptingRequests} />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex ${heightClass} flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#E8F0EA] via-[#F2EFE6] to-[#F7F5EF] px-4 text-center`}
    >
      <div className="absolute left-3 top-3">
        <AcceptingBadge accepting={facility.acceptingRequests} />
      </div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C2D6CC] bg-white/90 text-[#174B4A] shadow-2xs">
        <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
          hotel
        </span>
      </div>
      <p className="mt-2 text-xs font-semibold text-[#5B6E69]">Cơ sở lưu trú TripMate</p>
    </div>
  );
}

function staysCatalogPath(term: string, status: 'all' | 'open' | 'closed', beforeId?: number): string {
  const params = new URLSearchParams({ query: term });
  if (status === 'open') params.set('acceptingRequests', 'true');
  else if (status === 'closed') params.set('acceptingRequests', 'false');
  if (beforeId !== undefined) params.set('beforeId', String(beforeId));
  return `/stays?${params}`;
}

export function StayCatalog({ itineraryId, initialStatus = 'all' }: { itineraryId?: number; initialStatus?: 'all' | 'open' }) {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed'>(initialStatus);
  const [items, setItems] = useState<StayFacility[]>([]);
  const [nextId, setNextId] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [origin, setOrigin] = useState<GeoPoint>();
  const [nearbyStatus, setNearbyStatus] = useState<NearbyStatus>('idle');
  const [radius, setRadius] = useState<StayRadius>('all');
  const [truncated, setTruncated] = useState(false);
  const searchVersion = useRef(0);
  const locateVersion = useRef(0);

  const serverStatus = origin ? 'all' : statusFilter;

  useEffect(() => {
    const controller = new AbortController();
    const version = ++searchVersion.current;
    // With a location the whole catalog is needed to find the nearest stays; otherwise page by 30.
    const load = origin
      ? fetchStaysForNearby(term, controller.signal).then((result) => ({ ...result, nextId: undefined }))
      : stayRequest<StayFacility[]>(staysCatalogPath(term, serverStatus), { signal: controller.signal })
        .then((result) => ({
          items: result,
          truncated: false,
          nextId: result.length === 30 ? result.at(-1)?.poiId : undefined,
        }));
    load
      .then((result) => {
        if (version !== searchVersion.current) return;
        setItems(result.items);
        setNextId(result.nextId);
        setTruncated(result.truncated);
        setLoading(false);
      })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) {
          setError(errorText(reason, 'Không thể xử lý yêu cầu lưu trú. Vui lòng thử lại.'));
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [term, origin, serverStatus]);

  const ranked = useMemo<RankedStay[]>(
    () => (origin ? rankStaysByDistance(items, origin) : items.map((facility) => ({ facility, distanceKm: null }))),
    [items, origin],
  );
  const suggestions = useMemo(() => (origin ? pickNearbySuggestions(ranked) : []), [ranked, origin]);

  const visibleItems = useMemo(() => {
    const byRadius = origin ? withinRadius(ranked, radius) : ranked;
    if (statusFilter === 'open') return byRadius.filter((item) => item.facility.acceptingRequests);
    if (statusFilter === 'closed') return byRadius.filter((item) => !item.facility.acceptingRequests);
    return byRadius;
  }, [ranked, origin, radius, statusFilter]);

  async function locate() {
    const attempt = ++locateVersion.current;
    setNearbyStatus('locating');
    try {
      const point = await requestBrowserPosition();
      if (attempt !== locateVersion.current) return;
      setNextId(undefined);
      setLoading(true);
      setError('');
      setOrigin(point);
      setNearbyStatus('active');
    } catch (reason) {
      if (attempt !== locateVersion.current) return;
      setNearbyStatus(reason as GeoFailure);
    }
  }

  function clearLocation() {
    locateVersion.current += 1;
    setNearbyStatus('idle');
    setRadius('all');
    if (!origin) return;
    setLoading(true);
    setError('');
    setOrigin(undefined);
  }

  async function loadMore() {
    if (!nextId || loading) return;
    const version = searchVersion.current;
    setLoading(true);
    setError('');
    try {
      const result = await stayRequest<StayFacility[]>(
        staysCatalogPath(term, serverStatus, nextId),
      );
      if (version !== searchVersion.current) return;
      setItems((current) => [...current, ...result]);
      setNextId(result.length === 30 ? result.at(-1)?.poiId : undefined);
    } catch (reason) {
      if (version === searchVersion.current && reason instanceof Error) setError(errorText(reason, 'Không thể xử lý yêu cầu lưu trú. Vui lòng thử lại.'));
    } finally {
      if (version === searchVersion.current) setLoading(false);
    }
  }

  function selectStatus(next: 'all' | 'open' | 'closed') {
    if (next === statusFilter) return;
    setStatusFilter(next);
    if (!origin) {
      setItems([]);
      setNextId(undefined);
      setLoading(true);
      setError('');
    }
  }

  function search(next: string) {
    if (next === term) return;
    setItems([]);
    setNextId(undefined);
    setLoading(true);
    setError('');
    setTerm(next);
  }

  const initialLoading = loading && items.length === 0;
  const hasFilter = term !== '' || statusFilter !== 'all' || radius !== 'all';
  const summary = initialLoading
    ? 'Đang tải danh sách nơi ở...'
    : `Đang hiển thị ${visibleItems.length} cơ sở lưu trú${term ? ` cho “${term}”` : ''}${
      origin ? ', sắp xếp từ gần đến xa' : ''}`;

  return (
    <TravelServicePage active="stays" itineraryId={itineraryId}>
      <TravelServiceHero
        icon="hotel"
        kicker="Lưu trú khách sạn & homestay"
        title="Tìm nơi ở phù hợp cho chuyến đi của bạn"
        description={STAY_DIRECT_EXCHANGE_NOTICE}
        search={{
          id: 'stay-search-input',
          label: 'Tìm theo tên cơ sở hoặc khu vực',
          placeholder: 'Tìm khách sạn, homestay hoặc khu vực (Hội An, Huế...)',
          value: query,
          maxLength: 150,
          onChange: setQuery,
          onSubmit: () => search(query.trim()),
        }}
      />

      <NearbyStaysPanel
        status={nearbyStatus}
        suggestions={suggestions}
        loading={loading}
        itineraryId={itineraryId}
        onLocate={() => void locate()}
        onClear={clearLocation}
      />

      <TravelServiceResultsBar summary={summary}>
        {origin ? <NearbyRadiusChips options={STAY_RADIUS_OPTIONS} value={radius} onChange={setRadius} /> : null}
        <div role="group" aria-label="Lọc theo trạng thái nhận yêu cầu" className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Tất cả'],
              ['open', 'Đang nhận yêu cầu'],
              ['closed', 'Chưa mở nhận yêu cầu'],
            ] as const
          ).map(([key, label]) => (
            <TravelServiceFilterChip key={key} pressed={statusFilter === key} onClick={() => selectStatus(key)}>
              {label}
            </TravelServiceFilterChip>
          ))}
        </div>
        {hasFilter ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setRadius('all');
              const termChanged = term !== '';
              const statusWillRefetch = !origin && statusFilter !== 'all';
              setStatusFilter('all');
              if (termChanged || statusWillRefetch) {
                setItems([]);
                setNextId(undefined);
                setLoading(true);
                setError('');
              }
              if (termChanged) setTerm('');
            }}
            className="font-bold text-[#174B4A] hover:underline"
          >
            Xóa bộ lọc
          </button>
        ) : null}
      </TravelServiceResultsBar>

      {error ? (
        <div className="mb-4">
          <TravelServiceErrorAlert message={error} />
        </div>
      ) : null}

      {initialLoading ? (
        <TravelServiceSkeletonGrid />
      ) : !error && visibleItems.length === 0 ? (
        <TravelServiceEmptyState
          icon="hotel"
          title={nextId ? 'Chưa tìm thấy nơi phù hợp trong số cơ sở đã tải' : 'Chưa tìm thấy cơ sở lưu trú phù hợp'}
          hint={
            nextId ? 'Tải thêm cơ sở để tiếp tục tìm với bộ lọc này.' : origin && radius !== 'all'
              ? 'Hãy nới rộng khoảng cách, thử từ khóa khu vực khác hoặc đổi bộ lọc trạng thái nhận yêu cầu.'
              : 'Hãy thử từ khóa khu vực khác hoặc đổi bộ lọc trạng thái nhận yêu cầu.'
          }
        />
      ) : (
        <ul aria-label="Danh sách cơ sở lưu trú" className={TRAVEL_SERVICE_CATALOG_GRID}>
          {visibleItems.map(({ facility, distanceKm }) => {
            const detailHref = `/stays/${facility.poiId}${itineraryId ? `?itineraryId=${itineraryId}` : ''}`;
            const accepting = facility.acceptingRequests;
            const resolvedImage = resolvePoiCoverImage(
              facility.name,
              facility.address,
              facility.imageUrl,
            );
            return (
              <TravelServiceCard
                key={facility.poiId}
                href={detailHref}
                imageUrl={resolvedImage}
                imageAlt={facility.name}
                fallbackIcon="hotel"
                fallbackLabel="Cơ sở lưu trú TripMate"
                badge={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TravelServiceStatusBadge
                      open={accepting}
                      label={accepting ? 'Đang nhận yêu cầu' : 'Chưa mở nhận yêu cầu'}
                    />
                    <DistanceBadge distanceKm={distanceKm} />
                  </div>
                }
                footer={
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    {canUseStayStartPoint(facility) ? (
                      <Link
                        href={`/plan?stayPoiId=${facility.poiId}`}
                        className={`${BTN_TEAL_SOFT} flex-1 justify-center`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          trip_origin
                        </span>
                        <span>Dùng làm điểm xuất phát</span>
                      </Link>
                    ) : (
                      <span className="text-[11px] font-medium text-[#5B6E69]">
                        {accepting ? 'Giá phòng theo phản hồi của cơ sở' : 'Chưa nhận yêu cầu trực tuyến'}
                      </span>
                    )}
                    <Link
                      href={detailHref}
                      className={`${accepting ? TRAVEL_SERVICE_BTN_PRIMARY : TRAVEL_SERVICE_BTN_SECONDARY} shrink-0`}
                    >
                      {accepting ? 'Gửi yêu cầu' : 'Xem thông tin'}
                    </Link>
                  </div>
                }
              >
                <TravelServiceCardHeading
                  href={detailHref}
                  title={facility.name}
                  location={facility.address}
                  description={facility.description}
                />
              </TravelServiceCard>
            );
          })}
        </ul>
      )}

      {origin && truncated && !loading ? (
        <p className="mt-6 text-center text-xs text-[#5B6E69]">
          Khoảng cách đang được tính trên {items.length} cơ sở đầu tiên. Hãy nhập khu vực để thu hẹp kết quả.
        </p>
      ) : null}

      {nextId && !initialLoading ? (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            className={TRAVEL_SERVICE_BTN_SECONDARY}
            disabled={loading}
            onClick={() => void loadMore()}
          >
            {loading ? 'Đang tải thêm…' : 'Xem thêm cơ sở lưu trú'}
          </button>
        </div>
      ) : null}
    </TravelServicePage>
  );
}

export function StayDetail({ poiId, itineraryId }: { poiId: number; itineraryId?: number }) {
  const session = useWebSession();
  return <StayDetailContent
    key={`${poiId}:${itineraryId ?? ''}:${session.context?.userId ?? ''}:${session.context?.role ?? ''}`}
    poiId={poiId}
    itineraryId={itineraryId}
    session={session}
  />;
}

const STAY_NIGHT_PRESETS = [1, 2, 3, 5] as const;

const STAY_QUICK_NOTES = [
  'Nhận phòng sớm (nếu trống)',
  'Trả phòng muộn',
  'Ưu tiên phòng giường đôi',
  'Phòng yên tĩnh / tầng cao',
];

function addDaysIsoDate(dateKey: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const parsed = new Date(`${dateKey}T12:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Date(parsed.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function StayDetailContent({ poiId, itineraryId, session }: {
  poiId: number; itineraryId?: number; session: ReturnType<typeof useWebSession>;
}) {
  const [facility, setFacility] = useState<StayFacility>();
  const [receipt, setReceipt] = useState<StayInquiry>();
  const [arrival, setArrival] = useState('');
  const [departure, setDeparture] = useState('');
  const [guestsInput, setGuestsInput] = useState('2');
  const [note, setNote] = useState('');
  const parsedGuests = Number(guestsInput);
  const guests = Number.isFinite(parsedGuests) && parsedGuests >= 1 ? Math.trunc(parsedGuests) : 1;
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ body: string; key: string } | null>(null);
  const submitLock = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    stayRequest<StayFacility>(`/stays/${poiId}`, { signal: controller.signal })
      .then((value) => { if (!controller.signal.aborted) setFacility(value); })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setLoadError(errorText(reason, 'Không thể xử lý yêu cầu lưu trú. Vui lòng thử lại.'));
      });
    return () => {
      controller.abort();
      submitLock.current?.abort();
    };
  }, [poiId]);

  const nights = countStayNights(arrival, departure);
  const today = todayInVietnam();
  const showPlanAction = canAccessTravelerActions(session.status, session.context);
  const nonTravelerWorkspace =
    session.status === 'authenticated' && session.context && session.context.role !== 'Traveler'
      ? getWorkspaceActionMeta(session.context)
      : null;

  function toggleStayQuickNote(tag: string) {
    setNote((prev) => {
      const parts = prev
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean);
      const exists = parts.includes(tag);
      const next = exists ? parts.filter((part) => part !== tag) : [...parts, tag];
      return next.join('; ').slice(0, 1000);
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const userId = session.context?.role === 'Traveler' ? session.context.userId : undefined;
    if (submitLock.current || !userId || !facility?.acceptingRequests || receipt) return;
    const values = new FormData(event.currentTarget);
    const submittedArrival = String(values.get('arrival') ?? '');
    const submittedDeparture = String(values.get('departure') ?? '');
    const submittedGuests = Number(values.get('guests'));
    const contactName = String(values.get('contactName') ?? '').trim();
    const contact = String(values.get('contact') ?? '').trim();
    const submittedNote = String(values.get('note') ?? '').trim() || null;
    if (!submittedArrival || submittedArrival < todayInVietnam()) {
      setSubmitError('Ngày nhận phòng phải từ hôm nay theo giờ Việt Nam.');
      return;
    }
    if (!submittedDeparture || countStayNights(submittedArrival, submittedDeparture) < 1) {
      setSubmitError('Ngày trả phòng phải sau ngày nhận phòng.');
      return;
    }
    if (
      !Number.isInteger(submittedGuests) ||
      submittedGuests < 1 ||
      submittedGuests > 2147483647 ||
      !contactName ||
      contactName.length > 150 ||
      (submittedNote && submittedNote.length > 1000)
    ) {
      setSubmitError('Kiểm tra số khách, tên liên hệ và độ dài ghi chú.');
      return;
    }
    if (contact.length > 254 || !validStayContact(contact)) {
      setSubmitError('Vui lòng nhập email hoặc số điện thoại hợp lệ.');
      return;
    }
    const body = JSON.stringify({
      poiId,
      itineraryId,
      arrival: submittedArrival,
      departure: submittedDeparture,
      guests: submittedGuests,
      contactName,
      contact,
      note: submittedNote,
    });
    const controller = new AbortController();
    submitLock.current = controller;
    setSubmitError('');
    setBusy(true);
    let attempt: Awaited<ReturnType<typeof retryKeyForStay>> | undefined;
    try {
      const previous = pending.current;
      attempt = await retryKeyForStay(userId, body, previous?.body === body ? previous.key : crypto.randomUUID());
      if (controller.signal.aborted || AuthStorage.getContext()?.userId !== userId) return;
      pending.current = { body, key: attempt.key };
      const created = await stayRequest<StayInquiry>('/traveler/stay-inquiries', {
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': attempt.key },
        signal: controller.signal,
      });
      attempt.clear();
      if (!controller.signal.aborted) setReceipt(created);
    } catch (reason) {
      if (reason instanceof StayRequestError && [400, 404, 409].includes(reason.status)) {
        attempt?.clear();
        pending.current = null;
      }
      if (!controller.signal.aborted && reason instanceof Error) {
        if (reason instanceof StayRequestError && reason.code === 'Stay.FacilityClosed') {
          setFacility({ ...facility, acceptingRequests: false });
        }
        setSubmitError(errorText(reason, 'Không thể xử lý yêu cầu lưu trú. Vui lòng thử lại.'));
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      submitLock.current = null;
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]">
      <main className={`${TRAVEL_SERVICE_CONTAINER} space-y-5 py-8`}>
        {/* Breadcrumb */}
        <nav aria-label="Đường dẫn điều hướng" className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[#5B6E69]">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/stays${itineraryId ? `?itineraryId=${itineraryId}` : ''}`}
              className="inline-flex items-center gap-1 font-bold text-[#174B4A] hover:underline"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              Lưu trú
            </Link>
            {facility && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-bold text-[#1C2928]">{facility.name}</span>
              </>
            )}
          </div>
          {itineraryId && (
            <Link href={`/itinerary/${itineraryId}`} className="font-bold text-[#174B4A] hover:underline">
              Quay lại lịch trình #{itineraryId}
            </Link>
          )}
        </nav>

        {loadError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-2xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3.5 text-sm font-semibold text-[#991B1B]"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              error
            </span>
            <span>{loadError}</span>
          </div>
        )}

        {!facility && !loadError && (
          <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-[#5B6E69]">
            <span className="material-symbols-outlined animate-spin text-[20px] text-[#174B4A]" aria-hidden="true">
              progress_activity
            </span>
            Đang tải thông tin nơi ở…
          </div>
        )}

        {facility && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* LEFT (60%): Hotel Information + Separate Start-Point CTA */}
            <div className="space-y-5 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)]">
                <StayPhotoHeader facility={facility} tall />
                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <AcceptingBadge accepting={facility.acceptingRequests} />
                        <span className="rounded-full border border-[#DCE2DD] bg-[#FBF9F4] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#5B6E69]">
                          POI #{facility.poiId}
                        </span>
                      </div>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C2928]">
                        {facility.name}
                      </h1>
                    </div>

                    {/* Separate Start-Point Action */}
                    {showPlanAction && canUseStayStartPoint(facility) && (<Link
                      href={`/plan?stayPoiId=${facility.poiId}`}
                      className={BTN_COPPER_SOFT}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        trip_origin
                      </span>
                      Dùng làm điểm xuất phát
                    </Link>)}
                  </div>

                  {(facility.address || stayMapsHref({ latitude: facility.latitude, longitude: facility.longitude, address: facility.address })) && (() => {
                    const cleanAddress = stayLocationText(facility.address);
                    const facilityMapsHref = stayMapsHref({
                      latitude: facility.latitude,
                      longitude: facility.longitude,
                      address: facility.address,
                    });
                    return (
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5B6E69]">
                        <span className="inline-flex items-start gap-1.5">
                          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[18px] text-[#174B4A]" aria-hidden="true">
                            location_on
                          </span>
                          <span>{cleanAddress ?? 'Vị trí cơ sở'}</span>
                        </span>
                        {facilityMapsHref && (
                          <a
                            href={facilityMapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-[#174B4A] underline underline-offset-2 hover:text-[#103B39]"
                          >
                            Mở Google Maps
                          </a>
                        )}
                      </p>
                    );
                  })()}

                  {!facility.acceptingRequests && (
                    <div className="flex items-start gap-3 rounded-xl border border-[#CFD8D4] bg-[#EFF2F0] p-4">
                      <span className="material-symbols-outlined shrink-0 text-[22px] text-[#475955]" aria-hidden="true">
                        event_busy
                      </span>
                      <div>
                        <h2 className="text-sm font-bold text-[#1C2928]">Chưa mở nhận yêu cầu</h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                          Cơ sở hiện tạm đóng nhận yêu cầu lưu trú trực tuyến trên TripMate. Bạn vẫn có thể xem đầy đủ thông tin{showPlanAction && canUseStayStartPoint(facility) && <> hoặc chọn cơ sở này làm <strong>Điểm xuất phát</strong> khi lập lịch trình</>}.
                        </p>
                      </div>
                    </div>
                  )}

                  {facility.description && (
                    <div className="border-t border-[#EEF1ED] pt-4">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">
                        Giới thiệu cơ sở
                      </h2>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#1C2928]">
                        {facility.description}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {(session.context?.role === 'Traveler' || session.context?.role === 'ServiceProvider') && (
                <ClaimStay poiId={poiId} />
              )}
            </div>

            {/* RIGHT (40%): Sticky Simplified Inquiry Panel ("Gửi yêu cầu lưu trú") */}
            <aside className="lg:sticky lg:top-24 lg:col-span-5">
              {!facility.acceptingRequests ? (
                <section className="rounded-2xl border border-[#DCE2DD] bg-[#FCFCFA] p-5 shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)] sm:p-6">
                  <AcceptingBadge accepting={false} />
                  <h2 className="mt-3 font-display text-lg font-bold text-[#1C2928]">
                    Cơ sở tạm đóng nhận yêu cầu
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5B6E69]">
                    Hiện tại <strong>{facility.name}</strong> chưa mở nhận yêu cầu lưu trú trực tuyến qua TripMate. Bạn có thể quay lại danh mục để chọn các cơ sở đang mở.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <Link href={`/stays?status=open${itineraryId ? `&itineraryId=${itineraryId}` : ''}`} className={`${BTN_PRIMARY} w-full`}>
                      Xem cơ sở đang nhận yêu cầu
                    </Link>
                    {showPlanAction && canUseStayStartPoint(facility) && (<Link href={`/plan?stayPoiId=${facility.poiId}`} className={`${BTN_COPPER_SOFT} w-full py-2.5`}>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        trip_origin
                      </span>
                      Dùng làm điểm xuất phát
                    </Link>)}
                  </div>
                </section>
              ) : (
                <section
                  aria-label="Biểu mẫu gửi yêu cầu lưu trú"
                  className="overflow-hidden rounded-2xl border-2 border-[#C2D6CC] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.05)]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#C2D6CC] bg-[#E8F0EA] px-5 py-3.5">
                    <h2 className="font-display text-base font-bold text-[#174B4A]">
                      Gửi yêu cầu lưu trú
                    </h2>
                    <span className="rounded-full border border-[#C2D6CC] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                      {itineraryId ? `Gắn lịch trình #${itineraryId}` : 'Gửi trực tiếp'}
                    </span>
                  </div>

                  <div className="space-y-4 p-5">
                    {receipt ? (
                      <div role="status" className="space-y-4">
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#E6F7F0] p-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#065F46]">
                              Yêu cầu #{receipt.id}
                            </span>
                            <InquiryStatusBadge status={receipt.status} />
                          </div>
                          <h3 className="mt-2 font-display text-base font-bold text-[#1C2928]">
                            Đã gửi yêu cầu lưu trú tới cơ sở
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-[#3B4E4A]">
                            Yêu cầu của bạn đã được chuyển tới đối tác lưu trú của <strong>{facility.name}</strong>.
                          </p>
                          <dl className="mt-3 space-y-1 border-t border-[#A7F3D0] pt-2.5 text-xs text-[#1C2928]">
                            <div className="flex justify-between gap-2">
                              <dt className="text-[#5B6E69]">Nhận / Trả phòng</dt>
                              <dd className="font-bold">
                                {formatStayDate(receipt.arrival)} – {formatStayDate(receipt.departure)}
                                {countStayNights(receipt.arrival, receipt.departure) > 0
                                  ? ` (${countStayNights(receipt.arrival, receipt.departure)} đêm)`
                                  : ''}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt className="text-[#5B6E69]">Số khách</dt>
                              <dd className="font-bold">{receipt.guests} khách</dd>
                            </div>
                            {stayLocationText(facility.address) ? (
                              <div className="flex justify-between gap-2">
                                <dt className="text-[#5B6E69]">Địa điểm</dt>
                                <dd className="text-right font-medium">{stayLocationText(facility.address)}</dd>
                              </div>
                            ) : null}
                          </dl>
                        </div>

                        <DirectExchangeNotice />

                        <div className="flex flex-col gap-2">
                          <Link
                            href={stayRequestsHref(itineraryId, receipt.id)}
                            className={`${BTN_PRIMARY} w-full`}
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              receipt_long
                            </span>
                            Theo dõi yêu cầu
                          </Link>
                          {itineraryId && (
                            <Link href={`/itinerary/${itineraryId}`} className={`${BTN_SECONDARY} w-full`}>
                              Quay lại chi tiết lịch trình
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceipt(undefined)}
                            className="rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#5B6E69] transition hover:border-[#174B4A] hover:text-[#174B4A]"
                          >
                            Gửi thêm yêu cầu khác
                          </button>
                        </div>
                      </div>
                    ) : session.status === 'restoring' ? (
                      <p role="status" className="py-4 text-center text-sm text-[#5B6E69]">
                        Đang tải phiên đăng nhập…
                      </p>
                    ) : session.context?.role === 'Traveler' ? (
                      <form className="space-y-4" onSubmit={submit} noValidate>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-extrabold uppercase tracking-wide text-[#174B4A]">
                              1. Ngày lưu trú &amp; số khách
                            </p>
                            {nights > 0 ? (
                              <span className="rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                                {nights} đêm · {guests} khách
                              </span>
                            ) : null}
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label htmlFor="stay-arrival" className="block text-xs font-bold text-[#1C2928]">
                                Ngày nhận dự kiến <span className="text-[#E02D4D]">*</span>
                              </label>
                              <input
                                id="stay-arrival"
                                className={INPUT_CLASS}
                                required
                                type="date"
                                name="arrival"
                                min={today}
                                value={arrival}
                                onChange={(event) => {
                                  const nextArrival = event.target.value;
                                  setArrival(nextArrival);
                                  setSubmitError('');
                                  if (nextArrival && (!departure || departure <= nextArrival)) {
                                    setDeparture(addDaysIsoDate(nextArrival, 1));
                                  }
                                }}
                              />
                            </div>
                            <div>
                              <label htmlFor="stay-departure" className="block text-xs font-bold text-[#1C2928]">
                                Ngày trả dự kiến <span className="text-[#E02D4D]">*</span>
                              </label>
                              <input
                                id="stay-departure"
                                className={INPUT_CLASS}
                                required
                                type="date"
                                name="departure"
                                min={arrival || today}
                                value={departure}
                                onChange={(event) => {
                                  setDeparture(event.target.value);
                                  setSubmitError('');
                                }}
                              />
                            </div>
                          </div>

                          {arrival ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-[#5B6E69]">Chọn nhanh:</span>
                              {STAY_NIGHT_PRESETS.map((n) => {
                                const isSelected = nights === n;
                                return (
                                  <button
                                    key={n}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                      setDeparture(addDaysIsoDate(arrival, n));
                                      setSubmitError('');
                                    }}
                                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                                      isSelected
                                        ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                        : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]'
                                    }`}
                                  >
                                    {n} đêm
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}

                          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3.5 py-2.5">
                            <label htmlFor="stay-guests" className="text-xs font-bold text-[#1C2928]">
                              Số khách <span className="text-[#E02D4D]">*</span>
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                aria-label="Giảm lượng khách"
                                disabled={guests <= 1}
                                onClick={() => setGuestsInput(String(Math.max(1, guests - 1)))}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#BFC9C3] bg-white font-bold text-[#1C2928] disabled:opacity-40"
                              >
                                −
                              </button>
                              <input
                                id="stay-guests"
                                className="h-8 w-14 rounded-lg border border-[#BFC9C3] bg-white px-2 text-center text-sm font-extrabold text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
                                required
                                min={1}
                                max={2147483647}
                                type="number"
                                name="guests"
                                value={guestsInput}
                                onChange={(event) => {
                                  setGuestsInput(event.target.value);
                                  setSubmitError('');
                                }}
                              />
                              <button
                                type="button"
                                aria-label="Tăng lượng khách"
                                onClick={() => setGuestsInput(String(guests + 1))}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#BFC9C3] bg-white font-bold text-[#1C2928]"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3 border-t border-[#EEF1ED] pt-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-extrabold uppercase tracking-wide text-[#174B4A]">
                              2. Liên hệ &amp; ghi chú
                            </p>
                            {session.context?.fullName || session.context?.email ? (
                              <span className="rounded-full bg-[#E8F0EA] px-2 py-0.5 text-[10px] font-bold text-[#174B4A]">
                                Lấy từ tài khoản
                              </span>
                            ) : null}
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label htmlFor="stay-contact-name" className="block text-xs font-bold text-[#1C2928]">
                                Họ và tên <span className="text-[#E02D4D]">*</span>
                              </label>
                              <input
                                id="stay-contact-name"
                                className={INPUT_CLASS}
                                name="contactName"
                                required
                                maxLength={150}
                                defaultValue={session.context?.fullName ?? ''}
                                placeholder="Nhập họ tên của bạn"
                              />
                            </div>

                            <div>
                              <label htmlFor="stay-contact" className="block text-xs font-bold text-[#1C2928]">
                                Email hoặc số điện thoại <span className="text-[#E02D4D]">*</span>
                              </label>
                              <input
                                id="stay-contact"
                                className={INPUT_CLASS}
                                name="contact"
                                required
                                maxLength={254}
                                defaultValue={session.context?.email ?? ''}
                                placeholder="Email hoặc SĐT"
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="stay-note" className="block text-xs font-bold text-[#1C2928]">
                              Ghi chú tùy chọn
                            </label>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {STAY_QUICK_NOTES.map((tag) => {
                                const selected = note.includes(tag);
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => toggleStayQuickNote(tag)}
                                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                                      selected
                                        ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                        : 'border-[#C2D6CC] bg-[#E8F0EA] text-[#174B4A] hover:bg-[#DAE8DF]'
                                    }`}
                                  >
                                    {selected ? '✓ ' : '+ '}
                                    {tag}
                                  </button>
                                );
                              })}
                            </div>
                            <textarea
                              id="stay-note"
                              className={`${INPUT_CLASS} min-h-[72px] resize-y`}
                              name="note"
                              maxLength={1000}
                              value={note}
                              onChange={(event) => setNote(event.target.value)}
                              placeholder="Ví dụ: Giờ nhận phòng dự kiến, yêu cầu tư vấn phòng phù hợp..."
                            />
                          </div>
                        </div>

                        {nights > 0 ? (
                          <div className="flex items-center justify-between rounded-xl border border-[#C2D6CC] bg-[#E8F0EA]/60 px-3.5 py-2 text-xs">
                            <span className="font-semibold text-[#5B6E69]">Tóm tắt yêu cầu</span>
                            <strong className="text-[#174B4A]">
                              {formatStayDate(arrival)} – {formatStayDate(departure)} ({nights} đêm) · {guests} khách
                            </strong>
                          </div>
                        ) : null}

                        <DirectExchangeNotice />

                        {submitError ? (
                          <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
                            {submitError}
                          </p>
                        ) : null}

                        <button type="submit" className={`${BTN_PRIMARY} w-full py-3`} disabled={busy}>
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            send
                          </span>
                          {busy ? 'Đang gửi…' : 'Gửi yêu cầu lưu trú'}
                        </button>
                      </form>
                    ) : session.status === 'authenticated' && session.context ? (
                      <div className="space-y-3 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] p-4">
                        <p className="text-xs font-semibold leading-relaxed text-[#92400E]">
                          Tài khoản hiện tại ({getRoleDisplayLabel(session.context.role)}) không thuộc vai trò Du khách (Traveler) nên không thể gửi yêu cầu lưu trú.
                        </p>
                        {nonTravelerWorkspace && (
                          <Link href={nonTravelerWorkspace.href} className={`${BTN_PRIMARY} w-full text-xs`}>
                            {nonTravelerWorkspace.label}
                          </Link>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <DirectExchangeNotice />
                        <p className="text-xs leading-relaxed text-[#5B6E69]">
                          Đăng nhập tài khoản Du khách để gửi yêu cầu lưu trú tới <strong>{facility.name}</strong> và theo dõi phản hồi trực tiếp trên TripMate Web.
                        </p>
                        <Link
                          className={`${BTN_PRIMARY} w-full`}
                          href={`/sign-in?returnUrl=${encodeURIComponent(
                            `/stays/${poiId}${itineraryId ? `?itineraryId=${itineraryId}` : ''}`,
                          )}`}
                        >
                          Đăng nhập Du khách để gửi yêu cầu
                        </Link>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

export function StayRequestList({ requestId, itineraryId, embedded = false, onBookingChange }: {
  onBookingChange?: () => void;
  requestId?: number;
  itineraryId?: number;
  /** Rendered inside the shared "Yêu cầu của tôi" page, which owns the page title and chrome. */
  embedded?: boolean;
}) {
  const session = useWebSession();
  return <StayRequestListContent
    key={`${session.context?.userId ?? ''}:${session.context?.role ?? ''}:${requestId ?? ''}:${itineraryId ?? ''}`}
    requestId={requestId}
    itineraryId={itineraryId}
    embedded={embedded}
    onBookingChange={onBookingChange}
    session={session}
  />;
}

function StayRequestListContent({ requestId, itineraryId, embedded, session, onBookingChange }: {
  onBookingChange?: () => void;
  requestId?: number; itineraryId?: number; embedded: boolean; session: ReturnType<typeof useWebSession>;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | StayInquiry['status']>('all');
  const compare = useCompareSelection<StayInquiry>();
  const [compareOpen, setCompareOpen] = useState(false);
  const authenticated = session.context?.role === 'Traveler';
  const params = new URLSearchParams();
  if (itineraryId) params.set('itineraryId', String(itineraryId));
  if (statusFilter !== 'all') params.set('status', statusFilter);
  const base = '/traveler/stay-inquiries';
  const path = requestId ? `${base}/${requestId}` : `${base}${params.size ? `?${params}` : ''}`;
  const { items, error, hasMore, loadingMore, loadMore, reload } = useStayPages<StayInquiry>(authenticated ? path : undefined, !!requestId);

  const Wrapper = embedded ? 'div' : 'main';
  return (
    <div className={embedded ? 'text-[#1C2928]' : 'min-h-screen bg-[#F7F5EF] text-[#1C2928]'}>
      <Wrapper className={embedded ? 'space-y-5' : 'mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6 lg:px-8'}>
        {!embedded && <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#995436]">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                receipt_long
              </span>
              Theo dõi yêu cầu lưu trú
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#1C2928] sm:text-3xl">
              Yêu cầu lưu trú của tôi
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {requestId && (
              <Link href={stayRequestsHref(itineraryId)} className={BTN_SECONDARY}>
                {itineraryId ? 'Xem yêu cầu của chuyến đi' : 'Xem tất cả yêu cầu'}
              </Link>
            )}
            <Link href={itineraryId ? `/stays?itineraryId=${itineraryId}` : '/stays'} className={BTN_PRIMARY}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                hotel
              </span>
              Tìm nơi ở
            </Link>
          </div>
        </div>}

        {session.status === 'unauthenticated' && (
          <div className={`${SURFACE_CARD} space-y-3 p-6 text-center`}>
            <p className="text-sm font-semibold text-[#1C2928]">
              Vui lòng đăng nhập tài khoản Du khách để xem danh sách và phản hồi yêu cầu lưu trú.
            </p>
            <Link
              className={BTN_PRIMARY}
              href={`/sign-in?returnUrl=${encodeURIComponent(
                stayRequestsHref(itineraryId, requestId),
              )}`}
            >
              Đăng nhập Du khách
            </Link>
          </div>
        )}

        {session.status === 'authenticated' && session.context && session.context.role !== 'Traveler' && (
          (() => {
            const workspaceAction = getWorkspaceActionMeta(session.context);
            return (
              <div className="space-y-3 rounded-2xl border border-[#FDE68A] bg-[#FEF3E2] p-6 text-center">
                <p className="text-sm font-semibold text-[#92400E]">
                  Khu vực yêu cầu lưu trú chỉ dành cho tài khoản Du khách (Traveler). Bạn đang đăng nhập với vai trò{' '}
                  <strong>{getRoleDisplayLabel(session.context.role)}</strong>.
                </p>
                {workspaceAction && (
                  <Link className={BTN_PRIMARY} href={workspaceAction.href}>
                    {workspaceAction.label}
                  </Link>
                )}
              </div>
            );
          })()
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-sm font-semibold text-[#991B1B]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        {authenticated && !requestId && (
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', 'Tất cả'],
                ['Sent', stayStatus.Sent],
                ['Replied', stayStatus.Replied],
                ['Declined', stayStatus.Declined],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                aria-pressed={statusFilter === key}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === key
                    ? 'border-[#174B4A] bg-[#174B4A] text-white'
                    : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#174B4A]'
                }`}
              >
                {label}
                {statusFilter === key && items ? ` (${items.length})` : ''}
              </button>
            ))}
          </div>
        )}

        {authenticated && !items && !error && (
          <p role="status" className="px-4 py-6 text-center text-sm text-text-secondary">Đang tải yêu cầu lưu trú…</p>
        )}

        {items?.length === 0 && (
          <div className={`${SURFACE_CARD} p-10 text-center`}>
            <p className="text-base font-bold text-[#1C2928]">Bạn chưa có yêu cầu lưu trú nào.</p>
            <p className="mt-1 text-xs text-[#5B6E69]">
              Khám phá danh mục Lưu trú để gửi yêu cầu trực tiếp tới khách sạn, homestay hoặc resort.
            </p>
          </div>
        )}

        <ul className="space-y-4">
          {items?.map((item) => {
            const nights = countStayNights(item.arrival, item.departure);
            const address = stayLocationText(item.facilityAddress);
            const mapsHref = stayMapsHref({
              latitude: item.facilityLatitude,
              longitude: item.facilityLongitude,
              address: item.facilityAddress,
            });
            return (
              <li key={item.id} className={`${SURFACE_CARD} space-y-3 p-4 sm:p-5`}>
                <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#EEF1ED] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#5B6E69]">#{item.id}</span>
                      <InquiryStatusBadge status={item.status} />
                    </div>
                    <h2 className="mt-1.5 font-display text-lg font-bold text-[#1C2928]">
                      {item.facilityName}
                    </h2>
                    {(address || mapsHref) && (
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6E69]">
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            location_on
                          </span>
                          <span>{address ?? 'Vị trí cơ sở'}</span>
                        </span>
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-[#174B4A] underline underline-offset-2 hover:text-[#103B39]"
                          >
                            Mở Google Maps
                          </a>
                        )}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs font-semibold text-[#5B6E69]">Ngày nhận / trả dự kiến</p>
                    <p className="mt-0.5 text-sm font-bold text-[#1C2928]">
                      {formatStayDate(item.arrival)} – {formatStayDate(item.departure)}
                      {nights > 0 ? ` (${nights} đêm)` : ''} · {item.guests} khách
                    </p>
                  </div>
                </div>

                {item.status === 'Replied' && item.reply && (
                  <div className="rounded-xl border border-[#A7F3D0] bg-[#F4FAF7] p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        mark_chat_read
                      </span>
                      Phản hồi từ cơ sở
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#1C2928]">
                      {item.reply}
                    </p>
                  </div>
                )}

                {item.status === 'Declined' && item.reply && (
                  <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#991B1B]">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        info
                      </span>
                      Lý do từ chối từ cơ sở
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#7F1D1D]">
                      {item.reply}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#EEF1ED] bg-[#FBF9F4] px-3.5 py-2.5 text-xs">
                  <span>
                    <span className="font-semibold text-[#5B6E69]">Người liên hệ: </span>
                    <span className="font-bold text-[#1C2928]">{item.contactName}</span>
                  </span>
                  <span>
                    <span className="font-semibold text-[#5B6E69]">Kênh liên hệ: </span>
                    <span className="font-mono font-semibold text-[#1C2928]">{item.contact}</span>
                  </span>
                  {item.note && (
                    <p className="w-full pt-0.5 text-xs">
                      <span className="font-semibold text-[#5B6E69]">Ghi chú: </span>
                      <span className="whitespace-pre-wrap text-[#1C2928]">{item.note}</span>
                    </p>
                  )}
                </div>

                {item.offer ? (
                  <TravelerOfferCard
                    offer={item.offer}
                    facilityName={item.facilityName}
                    facilityAddress={item.facilityAddress}
                    facilityLatitude={item.facilityLatitude}
                    facilityLongitude={item.facilityLongitude}
                    onChanged={() => { reload(); onBookingChange?.(); }}
                  />
                ) : (
                  <DirectExchangeNotice />
                )}

                {item.offer?.status === 'Open' && (
                  <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-xs font-bold text-[#1C2928]">
                    <input
                      type="checkbox"
                      checked={compare.isSelected(String(item.id))}
                      disabled={compare.isFull && !compare.isSelected(String(item.id))}
                      onChange={() => compare.toggle(String(item.id), item)}
                      aria-label={`So sánh báo giá của ${item.facilityName}`}
                      className="h-4 w-4 cursor-pointer accent-[#174B4A] disabled:cursor-not-allowed"
                    />
                    <span>So sánh báo giá {formatVnd(item.offer.totalPrice)}</span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {item.poiId && item.canUseStartPoint && (
                    <Link href={`/plan?stayPoiId=${item.poiId}`} className={BTN_COPPER_SOFT}>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        trip_origin
                      </span>
                      Dùng làm điểm xuất phát
                    </Link>
                  )}
                  {item.itineraryId && (
                    <Link href={`/itinerary/${item.itineraryId}`} className={`${BTN_PRIMARY} py-2 text-xs`}>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        map
                      </span>
                      Quay lại chi tiết lịch trình
                    </Link>
                  )}
                  {item.poiId && (
                    <Link href={`/stays/${item.poiId}`} className={`${BTN_SECONDARY} py-2 text-xs`}>
                      Xem cơ sở
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {hasMore && (
          <button type="button" className={BTN_SECONDARY} onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Đang tải…' : 'Xem thêm yêu cầu'}
          </button>
        )}
      </Wrapper>
      <PriceCompareTray
        count={compare.count}
        noun="báo giá"
        onOpen={() => setCompareOpen(true)}
        onClear={() => { compare.clear(); setCompareOpen(false); }}
      />
      {compareOpen && compare.count >= 2 ? (
        <PriceCompareDialog
          title="So sánh báo giá khách sạn"
          {...buildStayOfferComparison(compare.items)}
          onClose={() => setCompareOpen(false)}
        />
      ) : null}
    </div>
  );
}

export function ItineraryStays({
  itineraryId,
  defaultExpanded = true,
}: {
  itineraryId: number;
  defaultExpanded?: boolean;
}) {
  const { context } = useWebSession();
  if (context?.role !== 'Traveler') return null;
  return (
    <ItineraryStaysContent
      key={`${context.userId}:${itineraryId}`}
      itineraryId={itineraryId}
      defaultExpanded={defaultExpanded}
    />
  );
}

function ItineraryStaysContent({
  itineraryId,
  defaultExpanded,
}: {
  itineraryId: number;
  defaultExpanded: boolean;
}) {
  const [suggestions, setSuggestions] = useState<StayFacility[]>([]);
  const [requests, setRequests] = useState<StayInquiry[]>([]);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);

  useEffect(() => {
    const controller = new AbortController();
    stayRequest<StayFacility[]>(`/traveler/itineraries/${itineraryId}/stay-suggestions`, {
      signal: controller.signal,
    })
      .then((value) => { if (!controller.signal.aborted) setSuggestions(value); })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    stayRequest<StayInquiry[]>(`/traveler/stay-inquiries?itineraryId=${itineraryId}`, {
      signal: controller.signal,
    })
      .then((value) => { if (!controller.signal.aborted) setRequests(value); })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [itineraryId]);

  const summaryParts: string[] = [];
  if (requests.length > 0) summaryParts.push(`${requests.length} yêu cầu`);
  if (suggestions.length > 0) summaryParts.push(`${suggestions.length} gợi ý`);
  const summaryText = summaryParts.length > 0 ? summaryParts.join(' · ') : 'Tùy chọn';

  return (
    <section
      aria-labelledby="stays-heading"
      className="overflow-hidden rounded-2xl border border-[#C2D6CC] bg-white shadow-2xs"
    >
      <div className="flex items-center justify-between gap-2 bg-[#E8F0EA]/80 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A] rounded-lg"
        >
          <span className="material-symbols-outlined shrink-0 text-[18px] text-[#174B4A]" aria-hidden="true">
            hotel
          </span>
          <div className="min-w-0">
            <h2 id="stays-heading" className="font-display text-sm font-bold text-[#174B4A]">
              Lưu trú
            </h2>
            <p className="truncate text-[11px] font-medium text-[#5B6E69]">{summaryText}</p>
          </div>
          <span
            className={`material-symbols-outlined ml-auto shrink-0 text-[18px] text-[#174B4A] transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          >
            expand_more
          </span>
        </button>
        <Link
          href={`/stays?itineraryId=${itineraryId}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#174B4A] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#103B39]"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            search
          </span>
          Tìm nơi ở
        </Link>
      </div>

      {expanded && (
        <div className="max-h-80 space-y-3 overflow-y-auto border-t border-[#DCE2DD] p-3.5">
          <p className="text-[11px] leading-relaxed text-[#5B6E69]">
            Tách khỏi tuyến tham quan. Gửi yêu cầu lưu trú trực tiếp tới cơ sở hoặc chọn làm{' '}
            <strong>Điểm xuất phát</strong>.
          </p>

          {failed && (
            <p role="status" className="rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3 py-2 text-xs text-[#5B6E69]">
              Chưa tải được dữ liệu lưu trú lúc này. Bạn vẫn có thể bấm Tìm nơi ở ở trên.
            </p>
          )}

          {requests.length > 0 && (
            <div className="space-y-2 border-t border-[#EEF1ED] pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
                  Yêu cầu đã gửi ({requests.length})
                </h3>
                <Link
                  href={stayRequestsHref(itineraryId)}
                  className="text-[11px] font-bold text-[#174B4A] hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {requests.map((item) => (
                <div key={item.id} className="space-y-1.5 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Link
                      href={stayRequestsHref(itineraryId, item.id)}
                      className="text-xs font-bold text-[#1C2928] hover:text-[#174B4A] hover:underline"
                    >
                      {item.facilityName}
                    </Link>
                    <InquiryStatusBadge status={item.status} />
                  </div>
                  <p className="text-[11px] font-medium text-[#5B6E69]">
                    {formatStayDate(item.arrival)} – {formatStayDate(item.departure)} · {item.guests} khách
                  </p>
                  {item.status === 'Replied' && item.reply && (
                    <p className="line-clamp-2 rounded-lg border border-[#A7F3D0] bg-[#F4FAF7] px-2 py-1.5 text-[11px] text-[#1C2928]">
                      {item.reply}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <Link
                      href={stayRequestsHref(itineraryId, item.id)}
                      className={`${BTN_SECONDARY} px-2 py-1 text-[11px]`}
                    >
                      Chi tiết yêu cầu
                    </Link>
                    {item.poiId && item.canUseStartPoint && (
                      <Link
                        href={`/plan?stayPoiId=${item.poiId}`}
                        className={`${BTN_COPPER_SOFT} px-2 py-1 text-[11px]`}
                      >
                        Dùng làm điểm xuất phát
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="space-y-2 border-t border-[#EEF1ED] pt-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
                Gợi ý lưu trú ({suggestions.length})
              </h3>
              <div className="space-y-2">
                {suggestions.map((item) => (
                  <div
                    key={item.poiId}
                    className="space-y-1.5 rounded-xl border border-[#DCE2DD] bg-white p-2.5 transition hover:border-[#174B4A]/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/stays/${item.poiId}?itineraryId=${itineraryId}`}
                          className="block truncate text-xs font-bold text-[#1C2928] hover:text-[#174B4A]"
                        >
                          {item.name}
                        </Link>
                        {item.address && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[#5B6E69]">{withoutPostcode(item.address)}</p>
                        )}
                      </div>
                      <AcceptingBadge accepting={item.acceptingRequests} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Link
                        href={`/stays/${item.poiId}?itineraryId=${itineraryId}`}
                        className={`${BTN_TEAL_SOFT} px-2.5 py-1 text-[11px]`}
                      >
                        {item.acceptingRequests ? 'Gửi yêu cầu' : 'Xem thông tin'}
                      </Link>
                      {canUseStayStartPoint(item) && (
                        <Link
                          href={`/plan?stayPoiId=${item.poiId}`}
                          className={`${BTN_SECONDARY} px-2.5 py-1 text-[11px]`}
                        >
                          Dùng làm điểm xuất phát
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

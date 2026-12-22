'use client';

import { itineraryStatusLabel } from '@/lib/displayLabels';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { TripMateSelect } from '@/components/ui/TripMateSelect';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import {
  deleteDraftItinerary,
  getItineraryById,
  getTripById,
  type ItineraryListSort,
  ItineraryHttpError,
  type ItinerarySummaryDto,
  listMyItineraries,
} from '../services/schedulingApi';
import { formatVietnamDayLabel, formatVietnamTime, vietnamDayKey } from '../types/schedulingTypes';
import {
  classifyTripRowKind,
  classifyTrips,
  countTripsByFilter,
  filterTrips,
  formatDateStub,
  formatRemainingRoutePreview,
  formatRoutePreview,
  formatTimeRange,
  formatTransportLabel,
  formatTripCost,
  formatTripDateSpan,
  formatTripDisplayTitle,
  formatTripDuration,
  groupTripsByDate,
  tripRowIdentityKey,
  type TripFilter,
} from '../utils/myItinerariesPresentation';
import { formatMinutes } from '../utils/itineraryPresentation';
import { ShareItineraryToChatDialog } from './ShareItineraryToChatDialog';

const PAGE_SIZE = 20;

/** Row actions of DN-04: share a copy into a chat, delete a draft. */
interface TripActions {
  onShare: (trip: ItinerarySummaryDto) => void;
  onDelete: (trip: ItinerarySummaryDto) => void;
}

/** The owner shares a single-day itinerary; a whole multi-day trip has no one itinerary to share. */
function canShareTrip(trip: ItinerarySummaryDto): boolean {
  return trip.canManage && classifyTripRowKind(trip) !== 'full-multi-day';
}

/** Mirrors the server: only the owner's draft that is not a day of a multi-day trip. */
function canDeleteTrip(trip: ItinerarySummaryDto): boolean {
  return trip.canManage && trip.status === 'Draft' && trip.tripId == null && trip.openNavigationSessionId === null;
}

const FILTER_OPTIONS: Array<{ key: TripFilter; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'confirmed', label: 'Đã chốt' },
  { key: 'draft', label: 'Bản nháp' },
  { key: 'shared', label: 'Được chia sẻ' },
];

/**
 * "Lịch trình của tôi" — Coastal Heritage Travel Library.
 * Separates live & confirmed trips from recent drafts and past trips, surfaces stop previews,
 * and lets the traveler filter, search, or sort by newest created.
 */
export function MyItinerariesPage() {
  const router = useRouter();
  const { status, context } = useWebSession();
  const [trips, setTrips] = useState<ItinerarySummaryDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadedPages, setLoadedPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TripFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sharing, setSharing] = useState<ItinerarySummaryDto | null>(null);
  const [deleting, setDeleting] = useState<ItinerarySummaryDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.myItineraries)}`);
    } else if (status === 'authenticated' && context && context.role !== 'Traveler') {
      router.replace(getRoleWorkspaceDestination(context));
    }
  }, [status, context, router]);

  const isTraveler = status === 'authenticated' && context?.role === 'Traveler';
  const accessToken = context?.accessToken;

  // Bumping `request` (even to the same page) re-runs the load effect for "Xem thêm", "Thử lại", and sort swaps.
  const [request, setRequest] = useState<{
    page: number;
    sort: ItineraryListSort;
    attempt: number;
  }>({ page: 1, sort: 'priority', attempt: 0 });

  useEffect(() => {
    if (!isTraveler) return;

    let active = true;
    const { page, sort } = request;
    async function loadPage() {
      try {
        const listOptions =
          sort === 'newest'
            ? { accessToken, sort: 'newest' as const, groupTrips: true }
            : { accessToken, groupTrips: true };
        const result = await listMyItineraries(page, PAGE_SIZE, listOptions);
        if (!active) return;
        setTrips((previous) => {
          if (page === 1) return result.items;
          const known = new Set(previous.map((trip) => tripRowIdentityKey(trip)));
          return [
            ...previous,
            ...result.items.filter((trip) => !known.has(tripRowIdentityKey(trip))),
          ];
        });
        setTotalCount(result.totalCount);
        setLoadedPages(page);
      } catch (failure) {
        if (!active) return;
        setError(
          failure instanceof ItineraryHttpError
            ? failure.message
            : 'Không thể tải danh sách chuyến đi. Vui lòng thử lại sau.',
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadPage();
    return () => {
      active = false;
    };
  }, [isTraveler, accessToken, request]);

  const requestPage = (page: number, nextSort: ItineraryListSort = request.sort) => {
    setIsLoading(true);
    setError(null);
    setRequest((previous) => ({ page, sort: nextSort, attempt: previous.attempt + 1 }));
  };

  const tripActions: TripActions = {
    onShare: setSharing,
    onDelete: (trip) => {
      setDeleteError(null);
      setDeleting(trip);
    },
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteDraftItinerary(deleting.itineraryId, { accessToken });
      const removedId = deleting.itineraryId;
      setTrips((previous) => previous.filter((item) => item.itineraryId !== removedId));
      setTotalCount((count) => Math.max(0, count - 1));
      setDeleting(null);
    } catch (failure) {
      setDeleteError(
        failure instanceof ItineraryHttpError ? failure.message : 'Không thể xóa bản nháp. Vui lòng thử lại sau.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSortChange = (nextSort: ItineraryListSort) => {
    if (nextSort === request.sort) return;
    requestPage(1, nextSort);
  };

  const filterCounts = useMemo(() => countTripsByFilter(trips, totalCount), [trips, totalCount]);
  const filteredTrips = useMemo(
    () => filterTrips(trips, filter, searchQuery),
    [trips, filter, searchQuery],
  );
  const classifiedTrips = useMemo(() => classifyTrips(trips), [trips]);

  if (status === 'restoring') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5EF]">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-8 w-8 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold text-[#5B6E69]">Đang tải chuyến đi của bạn…</p>
        </div>
      </div>
    );
  }

  if (!isTraveler) return null;

  const hasMore = trips.length < totalCount;
  const remainingCount = Math.max(0, totalCount - trips.length);
  const normalizedSearch = searchQuery.trim();
  const isSectionedView =
    request.sort === 'priority' && filter === 'all' && normalizedSearch.length === 0;
  const { live, upcoming, drafts, archive } = classifiedTrips;

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]">
      <main className="px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {/* Breadcrumb */}
          <nav
            aria-label="Đường dẫn điều hướng"
            className="mb-3 flex items-center gap-1.5 text-xs font-medium text-[#5B6E69]"
          >
            <Link href={ROUTES.home} className="transition hover:text-[#174B4A]">
              Trang chủ
            </Link>
            <span aria-hidden="true" className="text-[#DCE2DD]">
              /
            </span>
            <span className="font-semibold text-[#1C2928]">Lịch trình của tôi</span>
          </nav>

          {/* Compact Coastal Heritage Header */}
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#1C2928] sm:text-3xl">
                Lịch trình của tôi
              </h1>
              <p className="mt-1 max-w-2xl text-xs text-[#5B6E69] sm:text-sm">
                Quản lý chuyến đi đã chốt và các bản nháp vừa tạo của bạn.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={ROUTES.plan}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#174B4A] px-5 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#103B39]"
              >
                <PlusIcon />
                <span>Lập lịch trình mới</span>
              </Link>
            </div>
          </div>

          {/* Unified Filter, Search & Sort Toolbar */}
          {trips.length > 0 && (
            <div className="mb-7 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                role="group"
                aria-label="Lọc lịch trình theo trạng thái"
                className="flex flex-wrap items-center gap-2"
              >
                {FILTER_OPTIONS.map((option) => {
                  const active = filter === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(option.key)}
                      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-2xs'
                          : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A]/40 hover:text-[#1C2928]'
                      }`}
                    >
                      {option.label} ({filterCounts[option.key]})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#5B6E69]">
                    <SearchIcon />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    aria-label="Tìm theo điểm đến hoặc #ID"
                    placeholder="Tìm theo điểm đến hoặc #ID..."
                    className="min-h-10 w-full rounded-xl border border-[#DCE2DD] bg-white py-2 pl-9 pr-8 text-xs text-[#1C2928] placeholder:text-[#5B6E69]/80 focus:border-[#174B4A] focus:outline-none"
                  />
                  {searchQuery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Xóa từ khóa tìm kiếm"
                      className="absolute inset-y-0 right-2 flex items-center px-1 text-[#5B6E69] transition hover:text-[#1C2928]"
                    >
                      <CloseIcon />
                    </button>
                  )}
                </div>

                <TripMateSelect
                  ariaLabel="Sắp xếp lịch trình"
                  prefixLabel="Sắp xếp:"
                  variant="surface"
                  align="right"
                  className="w-full sm:w-auto"
                  value={request.sort}
                  onChange={(sort) => handleSortChange(sort as ItineraryListSort)}
                  options={[
                    { value: 'priority', label: 'Ưu tiên chuyến đi' },
                    { value: 'newest', label: 'Mới tạo nhất' },
                  ]}
                />
              </div>
            </div>
          )}

          {/* Error Alert */}
          {error && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 shadow-2xs"
            >
              <div className="flex items-center gap-2">
                <AlertIcon />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => requestPage(Math.max(loadedPages, 1), request.sort)}
                className="rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-800 shadow-2xs transition hover:bg-rose-50"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Initial Loading Spinner */}
          {trips.length === 0 && isLoading && (
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3">
              <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent" />
              <p className="text-xs font-semibold text-[#5B6E69]">Đang tải…</p>
            </div>
          )}

          {/* Empty Library State */}
          {trips.length === 0 && !isLoading && !error && (
            <div className="rounded-2xl border border-[#DCE2DD] bg-white p-12 text-center shadow-2xs">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F0EA] text-[#174B4A]">
                <CompassIcon />
              </div>
              <h2 className="mt-4 text-base font-bold text-[#1C2928]">Chưa có lịch trình</h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-[#5B6E69] sm:text-sm">
                Bạn chưa có chuyến đi nào. Lập lịch trình để bắt đầu chuyến đầu tiên.
              </p>
              <div className="mt-6">
                <Link
                  href={ROUTES.plan}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#174B4A] px-5 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#103B39]"
                >
                  <PlusIcon />
                  <span>Bắt đầu tạo lịch trình</span>
                </Link>
              </div>
            </div>
          )}

          {/* Sectioned View (Default Priority + All) */}
          {trips.length > 0 && isSectionedView && (
            <div className="space-y-8">
              {live.length > 0 && (
                <section aria-label="Chuyến đi đang diễn ra">
                  <SectionHeading
                    dotClassName="bg-emerald-600"
                    title={`Đang diễn ra trên app (${live.length})`}
                  />
                  <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {live.map((trip) => (
                      <FeaturedTripCard key={tripRowIdentityKey(trip)} trip={trip} accessToken={accessToken} actions={tripActions} />
                    ))}
                  </div>
                </section>
              )}

              {upcoming.length > 0 && (
                <section aria-label="Chuyến sắp tới đã chốt">
                  <SectionHeading
                    dotClassName="bg-[#174B4A]"
                    title={`Chuyến sắp tới · Đã chốt (${upcoming.length})`}
                  />
                  <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {upcoming.map((trip) => (
                      <FeaturedTripCard key={tripRowIdentityKey(trip)} trip={trip} accessToken={accessToken} actions={tripActions} />
                    ))}
                  </div>
                </section>
              )}

              {drafts.length > 0 && (
                <section aria-label="Bản nháp gần đây">
                  <SectionHeading
                    dotClassName="bg-[#B8683E]"
                    title={`Bản nháp gần đây (${drafts.length})`}
                    caption="Nhóm theo ngày · mới nhất lên đầu"
                  />
                  <div className="mt-3">
                    <DateGroupedTripList
                      trips={drafts}
                      accessToken={accessToken}
                      actions={tripActions}
                      hideDraftBadge
                      newestKey={tripRowIdentityKey(drafts[0])}
                    />
                  </div>
                </section>
              )}

              {archive.length > 0 && (
                <section aria-label="Lịch sử đã qua">
                  <SectionHeading
                    dotClassName="bg-[#9AA7A2]"
                    title={`Lịch sử · Đã qua (${archive.length})`}
                  />
                  <div className="mt-3">
                    <DateGroupedTripList trips={archive} accessToken={accessToken} actions={tripActions} />
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Flat Filtered / Search / Newest-First View */}
          {trips.length > 0 && !isSectionedView && (
            <section aria-label="Danh sách lịch trình đã lọc">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5B6E69]">
                  {request.sort === 'newest' && filter === 'all' && normalizedSearch.length === 0
                    ? `Mới tạo nhất lên đầu (${filteredTrips.length})`
                    : `Kết quả phù hợp (${filteredTrips.length})`}
                </p>
                {hasMore && (filter !== 'all' || normalizedSearch.length > 0) && (
                  <p className="text-xs text-[#5B6E69]">
                    Đang lọc trong {trips.length}/{totalCount} lịch trình đã tải
                  </p>
                )}
              </div>

              {filteredTrips.length === 0 ? (
                <div className="rounded-2xl border border-[#DCE2DD] bg-white p-10 text-center shadow-2xs">
                  <h2 className="text-base font-bold text-[#1C2928]">
                    Không tìm thấy lịch trình phù hợp
                  </h2>
                  <p className="mx-auto mt-1 max-w-md text-xs text-[#5B6E69]">
                    Thử đổi bộ lọc trạng thái hoặc xóa từ khóa tìm kiếm để xem toàn bộ lịch trình.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 inline-flex items-center rounded-xl border border-[#DCE2DD] bg-[#FAF9F5] px-4 py-2 text-xs font-semibold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              ) : (
                <DateGroupedTripList
                  trips={filteredTrips}
                  accessToken={accessToken}
                  actions={tripActions}
                  forceExpandAll={normalizedSearch.length > 0}
                  newestKey={
                    request.sort === 'newest' && filter === 'all' && normalizedSearch.length === 0
                      ? tripRowIdentityKey(filteredTrips[0])
                      : undefined
                  }
                />
              )}
            </section>
          )}

          {/* Pagination / Load More */}
          {hasMore && (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => requestPage(loadedPages + 1, request.sort)}
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-full border border-[#DCE2DD] bg-white px-5 py-2.5 text-xs font-semibold text-[#1C2928] shadow-2xs transition hover:border-[#174B4A] hover:text-[#174B4A] disabled:opacity-60"
              >
                {isLoading && (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#174B4A] border-t-transparent" />
                )}
                <span>
                  {isLoading
                    ? 'Đang tải…'
                    : `Xem thêm chuyến đi (còn ${remainingCount})`}
                </span>
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="mt-10 border-t border-[#DCE2DD] bg-white/80 py-8 text-center text-xs text-[#5B6E69]">
        <div className="mx-auto max-w-6xl px-4">
          <p>© 2026 TripMate. Nền tảng du lịch thông minh Việt Nam.</p>
        </div>
      </footer>

      {sharing ? (
        <ShareItineraryToChatDialog
          itineraryId={sharing.itineraryId}
          title={formatTripDisplayTitle(sharing)}
          onClose={() => setSharing(null)}
        />
      ) : null}
      {deleting ? (
        <DeleteDraftDialog
          title={formatTripDisplayTitle(deleting)}
          busy={isDeleting}
          error={deleteError}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

function SectionHeading({
  dotClassName,
  title,
  caption,
}: {
  dotClassName: string;
  title: string;
  caption?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dotClassName}`} />
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#1C2928]">{title}</h2>
      </div>
      {caption && <span className="text-xs text-[#5B6E69]">{caption}</span>}
    </div>
  );
}

function DateGroupedTripList({
  trips,
  accessToken,
  actions,
  newestKey,
  hideDraftBadge = false,
  forceExpandAll = false,
}: {
  trips: ItinerarySummaryDto[];
  accessToken?: string;
  actions?: TripActions;
  newestKey?: string;
  hideDraftBadge?: boolean;
  forceExpandAll?: boolean;
}) {
  const groups = useMemo(() => groupTripsByDate(trips), [trips]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-5">
      {groups.map((group, groupIndex) => {
        const isOpen = forceExpandAll ? true : expanded[group.key] ?? groupIndex < 3;
        return (
          <div key={group.key} className="space-y-2.5">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setExpanded((prev) => ({ ...prev, [group.key]: !isOpen }))}
              className="group flex w-full cursor-pointer items-center gap-3 py-1 text-left"
            >
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#103B39] px-3 py-1 text-xs font-bold text-white shadow-2xs">
                {group.shortDate}
              </span>
              {group.weekdayLabel ? (
                <span className="shrink-0 text-xs font-semibold text-[#5B6E69]">
                  {group.weekdayLabel}{group.year ? `, ${group.year}` : ''}
                </span>
              ) : null}
              <span aria-hidden="true" className="h-px flex-1 bg-[#DCE2DD]/80 transition-colors group-hover:bg-[#174B4A]/35" />
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DCE2DD] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#4A5D58] transition group-hover:border-[#174B4A]/40 group-hover:text-[#103B39] tabular-nums">
                <span>{group.items.length} lịch trình</span>
                <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
              </span>
            </button>

            {isOpen ? (
              <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-2xs divide-y divide-[#ECEEEB]">
                {group.items.map((trip) => {
                  const identity = tripRowIdentityKey(trip);
                  return (
                    <TicketTripRow
                      key={identity}
                      trip={trip}
                      inDateGroup
                      hideDraftBadge={hideDraftBadge}
                      isNewest={newestKey !== undefined && identity === newestKey}
                      accessToken={accessToken}
                      actions={actions}
                    />
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function FeaturedTripCard({
  trip,
  accessToken,
  actions,
}: {
  trip: ItinerarySummaryDto;
  accessToken?: string;
  actions?: TripActions;
}) {
  const rowKind = classifyTripRowKind(trip);
  const displayTitle = formatTripDisplayTitle(trip);
  const routePreview = formatRoutePreview(trip.previewStopNames, trip.stopCount);
  const dateStub = formatDateStub(trip.validFrom);
  const dateSpan = rowKind === 'full-multi-day' ? formatTripDateSpan(trip.validFrom, trip.validTo) : null;
  const timeRange = rowKind === 'full-multi-day' ? null : formatTimeRange(trip.validFrom, trip.validTo);
  const duration = rowKind === 'full-multi-day' ? null : formatTripDuration(trip.validFrom, trip.validTo);
  const transportLabel = formatTransportLabel(trip.transportMode);
  const hasMultiDay = rowKind === 'full-multi-day' && trip.tripId != null;
  const breakdown = useMultiDayBreakdown(hasMultiDay ? trip.tripId! : null, accessToken);

  const metaParts: string[] = [];
  if (rowKind !== 'full-multi-day' && timeRange) {
    metaParts.push(duration ? `${timeRange} (${duration})` : timeRange);
  }
  metaParts.push(`${trip.stopCount} điểm tham quan`);
  if (transportLabel) {
    metaParts.push(transportLabel);
  }
  const costLabel = formatTripCost(trip.totalEstimatedCost);
  if (costLabel) metaParts.push(costLabel);

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-[#DCE2DD] border-l-4 bg-white shadow-2xs transition-all hover:border-[#174B4A]/45 hover:shadow-md ${
        trip.openNavigationSessionId !== null ? 'border-l-emerald-600' : 'border-l-[#174B4A]'
      }`}
    >
      <Link href={ROUTES.itinerary(trip.itineraryId)} className="group flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={trip.status} />
              <LateBadge minutes={trip.lateMinutes} />
              {rowKind === 'full-multi-day' && trip.dayCount != null && (
                <span className="rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#174B4A]">
                  {trip.dayCount} ngày
                </span>
              )}
              {rowKind === 'single-day-of-trip' && trip.dayNo != null && trip.dayCount != null && (
                <span className="rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#174B4A]">
                  Ngày {trip.dayNo}/{trip.dayCount}
                </span>
              )}
              {trip.openNavigationSessionId !== null && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  Đang diễn ra trên app
                </span>
              )}
              {!trip.canManage && (
                <span className="rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B6E69]">
                  Được chia sẻ
                </span>
              )}
              <span className="text-xs font-medium text-[#5B6E69]">#{trip.itineraryId}</span>
              <span aria-hidden="true" className="text-xs text-[#DCE2DD]">·</span>
              <span className="text-xs font-medium text-[#5B6E69]">v{trip.version ?? 1}</span>
            </div>

            {dateSpan ? (
              <span className="rounded-full bg-[#F7F5EF] px-2.5 py-1 text-[11px] font-semibold text-[#5B6E69]">
                {dateSpan}
              </span>
            ) : (
              dateStub && (
                <span className="rounded-full bg-[#F7F5EF] px-2.5 py-1 text-[11px] font-semibold text-[#5B6E69]">
                  {dateStub.shortLabel}
                </span>
              )
            )}
          </div>

          <h3 className="mt-3 text-base font-bold tracking-tight text-[#1C2928] transition-colors group-hover:text-[#174B4A] line-clamp-2">
            {displayTitle}
          </h3>

          {routePreview && (
            <p className="mt-1.5 truncate text-xs text-[#5B6E69]">{routePreview}</p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEFE9] pt-3 text-xs">
          <span className="text-[#5B6E69]">{metaParts.join(' · ')}</span>
          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#174B4A] transition-transform group-hover:translate-x-0.5">
            <span>Mở lịch</span>
            <span className="sr-only"> — Xem lịch trình chi tiết</span>
            <ArrowRightIcon />
          </span>
        </div>
      </Link>

      {actions && (canShareTrip(trip) || canDeleteTrip(trip)) ? (
        <div className="flex justify-end gap-1.5 border-t border-[#ECEFE9] px-5 py-2">
          <TripActionButtons trip={trip} actions={actions} />
        </div>
      ) : null}

      {hasMultiDay ? (
        <div className="border-t border-[#ECEFE9] bg-[#FAF9F5]">
          <button
            type="button"
            aria-expanded={breakdown.open}
            onClick={() => void breakdown.toggle()}
            className="flex w-full cursor-pointer items-center justify-between px-5 py-2 text-xs font-semibold text-[#174B4A] transition hover:bg-[#EDF3EE]"
          >
            <span>{breakdown.open ? 'Thu gọn chi tiết ngày' : `Chi tiết ${trip.dayCount ?? 2} ngày & cụm điểm`}</span>
            <span aria-hidden="true">{breakdown.open ? '▴' : '▾'}</span>
          </button>
          <MultiDayPanel breakdown={breakdown} />
        </div>
      ) : null}
    </div>
  );
}

function TicketTripRow({
  trip,
  isNewest = false,
  inDateGroup = false,
  hideDraftBadge = false,
  accessToken,
  actions,
}: {
  trip: ItinerarySummaryDto;
  isNewest?: boolean;
  inDateGroup?: boolean;
  hideDraftBadge?: boolean;
  accessToken?: string;
  actions?: TripActions;
}) {
  const rowKind = classifyTripRowKind(trip);
  const displayTitle = formatTripDisplayTitle(trip);
  const routePreview = formatRemainingRoutePreview(trip, displayTitle);
  const dateStub = formatDateStub(trip.validFrom);
  const dateSpan = rowKind === 'full-multi-day' ? formatTripDateSpan(trip.validFrom, trip.validTo) : null;
  const timeRange = rowKind === 'full-multi-day' ? null : formatTimeRange(trip.validFrom, trip.validTo);
  const duration = rowKind === 'full-multi-day' ? null : formatTripDuration(trip.validFrom, trip.validTo);
  const transportLabel = formatTransportLabel(trip.transportMode);
  const fallbackSchedule =
    rowKind === 'full-multi-day' ? dateSpan : formatSchedule(trip.validFrom, trip.validTo);
  const hasMultiDay = rowKind === 'full-multi-day' && trip.tripId != null;
  const breakdown = useMultiDayBreakdown(hasMultiDay ? trip.tripId! : null, accessToken);

  const timeSummary =
    rowKind === 'full-multi-day'
      ? dateSpan ?? (trip.dayCount != null ? `${trip.dayCount} ngày` : 'Chuyến nhiều ngày')
      : timeRange
        ? duration
          ? `${timeRange} · ${duration}`
          : timeRange
        : 'Chưa đặt khung giờ';

  const rightDetailItems: string[] = [`${trip.stopCount} điểm tham quan`];
  if (transportLabel) rightDetailItems.push(transportLabel);
  const costLabel = formatTripCost(trip.totalEstimatedCost);
  if (costLabel) rightDetailItems.push(costLabel);
  rightDetailItems.push(`#${trip.itineraryId}`);

  const dotClass =
    trip.openNavigationSessionId !== null
      ? 'bg-emerald-600'
      : trip.status === 'Active' || trip.status === 'Accepted'
        ? 'bg-[#174B4A]'
        : trip.status === 'Draft'
          ? 'bg-[#C87D4B]'
          : 'bg-[#9AA7A2]';

  const showStatusBadge = !(hideDraftBadge && trip.status === 'Draft');

  const content = (
    <>
      <div className="flex flex-col transition-colors hover:bg-[#FAF9F5]/80 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href={ROUTES.itinerary(trip.itineraryId)}
          className="group flex min-w-0 flex-1 items-center gap-3.5 px-4 py-3.5 sm:px-5"
        >
          {inDateGroup ? (
            <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} />
          ) : (
            <div className="flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-xl border border-[#DCE2DD]/75 bg-[#F7F5EF] text-center">
              {dateStub ? (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wide text-[#5B6E69]">
                    {dateStub.weekday}
                  </span>
                  <span className="text-base font-extrabold leading-tight text-[#1C2928]">
                    {dateStub.day}
                  </span>
                  <span className="text-[10px] font-medium text-[#5B6E69]">{dateStub.month}</span>
                </>
              ) : (
                <span className="text-[11px] font-semibold text-[#5B6E69]">Tự tạo</span>
              )}
            </div>
          )}

          {/* Clean 2-line zero-duplication hierarchy */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="line-clamp-2 text-sm font-bold text-[#1C2928] transition-colors group-hover:text-[#006B5F] sm:truncate sm:text-[15px]">
                {displayTitle}
              </h3>
              {showStatusBadge ? <StatusBadge status={trip.status} /> : null}
              <LateBadge minutes={trip.lateMinutes} />
              {rowKind === 'single-day-of-trip' && trip.dayNo != null && trip.dayCount != null && (
                <span className="rounded-full bg-[#E8F0EA] px-2 py-0.5 text-[11px] font-semibold text-[#174B4A]">
                  Ngày {trip.dayNo}/{trip.dayCount}
                </span>
              )}
              {isNewest && (
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-[#174B4A]">
                  Mới tạo
                </span>
              )}
              {trip.openNavigationSessionId !== null && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  Đang diễn ra trên app
                </span>
              )}
              {!trip.canManage && (
                <span className="rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-2 py-0.5 text-[11px] font-semibold text-[#5B6E69]">
                  Được chia sẻ
                </span>
              )}
            </div>

            {routePreview ? (
              <p className="mt-0.5 truncate text-xs text-[#5B6E69]">{routePreview}</p>
            ) : (
              fallbackSchedule && (
                <p className="mt-0.5 truncate text-xs text-[#5B6E69]">{fallbackSchedule}</p>
              )
            )}
          </div>
        </Link>

        {/* Right Balanced Timing & Soft Pill Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-[#F0F2EF] px-4 py-2.5 sm:shrink-0 sm:justify-end sm:border-t-0 sm:py-3.5 sm:pl-0 sm:pr-5">
          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold text-[#1C2928] tabular-nums">{timeSummary}</p>
            <p className="mt-0.5 text-[11px] text-[#5B6E69] tabular-nums">{rightDetailItems.join(' · ')}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {hasMultiDay ? (
              <button
                type="button"
                aria-expanded={breakdown.open}
                onClick={() => void breakdown.toggle()}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-1.5 text-xs font-semibold text-[#174B4A] transition hover:border-[#174B4A]/45 hover:bg-[#E8F0EA]"
              >
                <span>{breakdown.open ? 'Thu gọn' : `${trip.dayCount ?? 2} ngày`}</span>
                <span aria-hidden="true">{breakdown.open ? '▴' : '▾'}</span>
              </button>
            ) : null}
            {actions ? <TripActionButtons trip={trip} actions={actions} /> : null}
            <Link
              href={ROUTES.itinerary(trip.itineraryId)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-[#DCE2DD] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#174B4A] hover:text-white"
            >
              <span>Xem</span>
              <span className="sr-only"> — Xem lịch trình chi tiết</span>
              <ArrowRightIcon />
            </Link>
          </div>
        </div>
      </div>

      {hasMultiDay ? <MultiDayPanel breakdown={breakdown} /> : null}
    </>
  );

  if (inDateGroup) {
    return <div>{content}</div>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-2xs transition-all hover:border-[#174B4A]/45 hover:shadow-sm">
      {content}
    </div>
  );
}

function TripActionButtons({ trip, actions }: { trip: ItinerarySummaryDto; actions: TripActions }) {
  const displayTitle = formatTripDisplayTitle(trip);
  return (
    <>
      {canShareTrip(trip) ? (
        <button
          type="button"
          onClick={() => actions.onShare(trip)}
          aria-label={`Chia sẻ ${displayTitle}`}
          className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-[#DCE2DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#174B4A] transition hover:border-[#174B4A]/45 hover:bg-[#E8F0EA]"
        >
          Chia sẻ
        </button>
      ) : null}
      {canDeleteTrip(trip) ? (
        <button
          type="button"
          onClick={() => actions.onDelete(trip)}
          aria-label={`Xóa bản nháp ${displayTitle}`}
          className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:border-rose-400 hover:bg-rose-50"
        >
          Xóa
        </button>
      ) : null}
    </>
  );
}

function DeleteDraftDialog({
  title,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-draft-title"
        aria-describedby="delete-draft-body"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id="delete-draft-title" className="text-base font-bold text-[#1C2928]">Xóa bản nháp?</h2>
        <p id="delete-draft-body" className="mt-2 text-sm text-[#5B6E69]">
          Bản nháp <strong className="text-[#1C2928]">{title}</strong> và mọi phiên bản của nó sẽ bị xóa, không
          khôi phục được. Bản sao đã gửi vào tin nhắn vẫn giữ nguyên.
        </p>
        {error ? <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-[#DCE2DD] px-4 py-2 text-sm font-semibold text-[#1C2928]"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface DayClusterRow {
  dayNo: number;
  dateLabel: string;
  itineraryId: number;
  stopCount: number;
  stops: string[];
}

interface MultiDayBreakdownState {
  open: boolean;
  loading: boolean;
  error: string | null;
  days: DayClusterRow[] | null;
  toggle: () => Promise<void>;
}

function formatDayShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

function useMultiDayBreakdown(tripId: number | null, accessToken?: string): MultiDayBreakdownState {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState<DayClusterRow[] | null>(null);

  async function toggle() {
    if (tripId === null) return;
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (days !== null || loading) return;
    setLoading(true);
    setError(null);
    try {
      const trip = await getTripById(tripId, { accessToken });
      const details = await Promise.all(
        trip.days.map(async (day) => {
          try {
            const detail = await getItineraryById(day.itineraryId, { accessToken });
            const stopNames = detail.items
              .filter((item) => item.kind === 'Visit' && item.poiName)
              .map((item) => item.poiName!.trim())
              .filter(Boolean);
            return {
              dayNo: day.dayNo,
              dateLabel: formatDayShortDate(day.date),
              itineraryId: day.itineraryId,
              stopCount: stopNames.length || day.stopCount,
              stops: stopNames,
            };
          } catch {
            return {
              dayNo: day.dayNo,
              dateLabel: formatDayShortDate(day.date),
              itineraryId: day.itineraryId,
              stopCount: day.stopCount,
              stops: [],
            };
          }
        }),
      );
      setDays(details.sort((a, b) => a.dayNo - b.dayNo));
    } catch {
      setError('Không thể tải chi tiết từng ngày.');
    } finally {
      setLoading(false);
    }
  }

  return { open, loading, error, days, toggle };
}

function MultiDayPanel({ breakdown }: { breakdown: MultiDayBreakdownState }) {
  if (!breakdown.open) return null;
  return (
    <div className="border-t border-[#ECEFE9] bg-[#FAF9F5]">
      {breakdown.loading ? (
        <p role="status" className="px-4 py-2.5 text-xs text-[#5B6E69] sm:px-5">
          Đang tải lịch trình từng ngày…
        </p>
      ) : breakdown.error ? (
        <p role="alert" className="px-4 py-2.5 text-xs text-rose-700 sm:px-5">
          {breakdown.error}
        </p>
      ) : breakdown.days && breakdown.days.length > 0 ? (
        <ul className="divide-y divide-[#E8ECE8]">
          {breakdown.days.map((day) => (
            <li key={day.itineraryId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#E8F0EA] px-1.5 py-0.5 font-bold text-[#103B39]">
                    Ngày {day.dayNo}
                  </span>
                  <span className="font-medium text-[#5B6E69] tabular-nums">{day.dateLabel}</span>
                  <span aria-hidden="true" className="text-[#CBD5D0]">·</span>
                  <span className="text-[#5B6E69] tabular-nums">{day.stopCount} điểm tham quan</span>
                </div>
                <p className="mt-1 truncate text-[11px] text-[#4A5D58]">
                  {day.stops.length > 0 ? day.stops.join(' → ') : 'Chưa có danh sách điểm tham quan'}
                </p>
              </div>
              <Link
                href={ROUTES.itinerary(day.itineraryId)}
                className="shrink-0 font-bold text-[#006B5F] hover:underline"
              >
                Mở ngày {day.dayNo} →
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** BUG-22: the plan ends after the time the traveler asked for. */
function LateBadge({ minutes }: { minutes?: number | null }) {
  if (!minutes || minutes <= 0) return null;
  return (
    <span className="rounded-full border border-amber-300 bg-[#FEF3E2] px-2 py-0.5 text-[11px] font-semibold text-amber-900">
      Trễ {formatMinutes(minutes)}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const toneClass =
    status === 'Active' || status === 'Accepted'
      ? 'bg-[#E8F0EA] text-[#174B4A]'
      : status === 'Draft'
        ? 'bg-[#FEF3E2] text-[#995436]'
        : 'bg-[#EEF1EE] text-[#5B6E69]';

  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${toneClass}`}>
      {itineraryStatusLabel(status)}
    </span>
  );
}

function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M8 3.25v9.5M3.25 8h9.5" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="7" cy="7" r="4.75" />
      <path d="m10.5 10.5 3.25 3.25" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    >
      <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-3.5 w-3.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-4 w-4 shrink-0 text-rose-600"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 5.25v3.5M8 11.25h.01" />
    </svg>
  );
}

function CompassIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-7 w-7"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
      <line x1="9" x2="9" y1="3" y2="18" />
      <line x1="15" x2="15" y1="6" y2="21" />
    </svg>
  );
}

/** "Thứ Năm, 15/10 · 18:42–22:27", or both dates when the trip runs past midnight. */
export function formatSchedule(from: string | null, to: string | null): string | null {
  if (!from) return null;
  const start = `${formatVietnamDayLabel(from)} · ${formatVietnamTime(from)}`;
  if (!to) return start;
  return vietnamDayKey(from) === vietnamDayKey(to)
    ? `${start}–${formatVietnamTime(to)}`
    : `${start} – ${formatVietnamDayLabel(to)} · ${formatVietnamTime(to)}`;
}

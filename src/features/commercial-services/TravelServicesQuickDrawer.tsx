'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { canUseStayStartPoint, stayRequest, type StayFacility } from '@/features/stays/stayApi';
import { errorText } from '@/lib/vietnameseText';

import {
  type CommercialCategory,
  type CommercialServiceListItem,
  exploreCommercialServices,
  formatVnd,
  type PagedCommercialServiceResponse,
  PRICE_UNIT_LABELS,
} from './commercialServiceApi';
import type { TravelServiceTab } from './TravelServicesTabs';

interface TravelServicesQuickDrawerProps {
  initialTab: TravelServiceTab;
  itineraryId?: number;
  contextSummary?: string;
  /** Open detail & full-page links in a new tab to protect unsaved form input (e.g. on /plan). */
  openLinksInNewTab?: boolean;
  /** Optional custom loaders (default to live API calls). */
  loadStays?: (query: string) => Promise<StayFacility[]>;
  loadServices?: (category: CommercialCategory, query: string) => Promise<PagedCommercialServiceResponse>;
  /** Optional quick action when opened from the trip planner so user can pick a stay immediately. */
  onSelectStayAsStart?: (stay: StayFacility) => void;
  onClose: () => void;
}

const TABS: { key: TravelServiceTab; label: string; icon: string; placeholder: string; hint: string }[] = [
  {
    key: 'stays',
    label: 'Lưu trú',
    icon: 'hotel',
    placeholder: 'Tìm tên khách sạn, homestay, khu vực…',
    hint: 'Trao đổi trực tiếp với cơ sở lưu trú về phòng trống, giá và nhận phòng.',
  },
  {
    key: 'Vehicle',
    label: 'Thuê xe',
    icon: 'two_wheeler',
    placeholder: 'Tìm xe máy, ô tô tự lái, đơn vị cho thuê…',
    hint: 'Thanh toán trực tiếp khi nhận xe · Nhà cung cấp xác nhận trong 24 giờ.',
  },
  {
    key: 'Restaurant',
    label: 'Nhà hàng',
    icon: 'restaurant',
    placeholder: 'Tìm nhà hàng, quán ăn, khu vực…',
    hint: 'Giữ bàn theo khung giờ · Thanh toán theo hóa đơn thực tế tại nhà hàng.',
  },
];

export function TravelServicesQuickDrawer({
  initialTab,
  itineraryId,
  contextSummary,
  openLinksInNewTab = false,
  loadStays,
  loadServices,
  onSelectStayAsStart,
  onClose,
}: TravelServicesQuickDrawerProps) {
  const [activeTab, setActiveTab] = useState<TravelServiceTab>(initialTab);
  const [searchTerm, setSearchTerm] = useState('');

  // Stays state
  const [stays, setStays] = useState<StayFacility[]>([]);
  const [staysLoading, setStaysLoading] = useState(false);
  const [staysError, setStaysError] = useState<string | null>(null);
  const [usedItineraryStaySuggestions, setUsedItineraryStaySuggestions] = useState(false);

  // Commercial services state (Vehicle / Restaurant)
  const [services, setServices] = useState<CommercialServiceListItem[]>([]);
  const [totalServices, setTotalServices] = useState(0);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const requestGenRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Lock page scroll while drawer is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Dismiss on Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const loadTabData = async (tab: TravelServiceTab, query: string) => {
    const gen = ++requestGenRef.current;
    const trimmed = query.trim();

    if (tab === 'stays') {
      setStaysLoading(true);
      setStaysError(null);
      setUsedItineraryStaySuggestions(false);
      try {
        let items: StayFacility[] = [];
        if (loadStays) {
          items = await loadStays(trimmed);
          if (itineraryId && !trimmed && items.length > 0 && gen === requestGenRef.current) {
            setUsedItineraryStaySuggestions(true);
          }
        } else {
          if (itineraryId && !trimmed) {
            try {
              const suggested = await stayRequest<StayFacility[]>(
                `/traveler/itineraries/${itineraryId}/stay-suggestions`,
              );
              if (Array.isArray(suggested) && suggested.length > 0) {
                items = suggested;
                if (gen === requestGenRef.current) setUsedItineraryStaySuggestions(true);
              }
            } catch {
              // Fall back to general published stays catalog below.
            }
          }
          if (items.length === 0) {
            const path = trimmed ? `/stays?query=${encodeURIComponent(trimmed)}` : '/stays';
            const catalog = await stayRequest<StayFacility[]>(path);
            items = Array.isArray(catalog) ? catalog : [];
          }
        }
        if (gen !== requestGenRef.current) return;
        setStays(items);
      } catch (error) {
        if (gen !== requestGenRef.current) return;
        setStays([]);
        setStaysError(
          errorText(error, 'Không thể tải danh sách cơ sở lưu trú. Vui lòng thử lại.'),
        );
      } finally {
        if (gen === requestGenRef.current) setStaysLoading(false);
      }
      return;
    }

    setServicesLoading(true);
    setServicesError(null);
    try {
      const response = loadServices
        ? await loadServices(tab as CommercialCategory, trimmed)
        : await exploreCommercialServices({
            category: tab as CommercialCategory,
            search: trimmed || undefined,
            page: 1,
            pageSize: 12,
          });
      if (gen !== requestGenRef.current) return;
      setServices(Array.isArray(response.items) ? response.items : []);
      setTotalServices(response.totalCount ?? response.items?.length ?? 0);
    } catch (error) {
      if (gen !== requestGenRef.current) return;
      setServices([]);
      setTotalServices(0);
      setServicesError(
        errorText(error, 'Không thể tải danh sách dịch vụ lúc này. Vui lòng thử lại.'),
      );
    } finally {
      if (gen === requestGenRef.current) setServicesLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadTabData(activeTab, searchTerm);
    }, searchTerm.trim() ? 250 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, searchTerm, itineraryId]);

  if (typeof document === 'undefined') return null;

  const activeMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];
  const itineraryQuery = itineraryId ? `itineraryId=${itineraryId}` : '';
  const fullPageHref =
    activeTab === 'stays'
      ? itineraryQuery
        ? `/stays?${itineraryQuery}`
        : '/stays'
      : itineraryQuery
        ? `/services?category=${activeTab}&${itineraryQuery}`
        : `/services?category=${activeTab}`;

  const requestsHref =
    activeTab === 'stays'
      ? itineraryQuery
        ? `/stays/requests?${itineraryQuery}`
        : '/stays/requests'
      : itineraryQuery
        ? `/services/requests?${itineraryQuery}`
        : '/services/requests';

  const linkTargetProps = openLinksInNewTab
    ? { target: '_blank' as const, rel: 'noopener noreferrer' }
    : {};

  const drawer = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-end bg-slate-900/40 backdrop-blur-[1px] sm:items-stretch"
      data-lenis-prevent
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="services-drawer-title"
        data-lenis-prevent
        className="flex h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#DCE2DD] bg-[#FBF9F4] shadow-2xl sm:h-full sm:max-w-[520px] sm:rounded-none sm:rounded-l-2xl sm:border-l sm:border-t-0"
      >
        {/* Top Header */}
        <div className="border-b border-[#DCE2DD] bg-white px-5 pb-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="services-drawer-title"
                  className="text-base font-bold text-[#1C2928]"
                >
                  {itineraryId ? `Dịch vụ cho lịch trình #${itineraryId}` : 'Xem nhanh Lưu trú & Dịch vụ'}
                </h2>
                {itineraryId && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      route
                    </span>
                    Gắn tự động
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#5B6E69]">
                {contextSummary ??
                  'Xem nhanh lựa chọn phù hợp ngay tại đây — bấm Xem chi tiết để mở trang chính đặt dịch vụ.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng dịch vụ"
              className="shrink-0 rounded-lg p-1.5 text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928]"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>

          {/* 3-Tab Switcher matching TravelServicesTabs */}
          <div
            role="tablist"
            aria-label="Danh mục dịch vụ nhanh"
            className="mt-3.5 grid grid-cols-3 gap-1.5 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setSearchTerm('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                    isActive
                      ? 'bg-[#174B4A] text-white shadow-2xs'
                      : 'text-[#5B6E69] hover:text-[#1C2928]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search bar */}
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              void loadTabData(activeTab, searchTerm);
            }}
            className="mt-3 flex gap-2"
          >
            <input
              ref={searchInputRef}
              type="search"
              aria-label={`Tìm kiếm ${activeMeta.label.toLowerCase()}`}
              placeholder={activeMeta.placeholder}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/15"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-[#174B4A] px-3.5 text-xs font-bold text-white transition hover:bg-[#103B39]"
            >
              Tìm
            </button>
          </form>

          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#5B6E69]">
            <span className="material-symbols-outlined text-[14px] text-[#174B4A]" aria-hidden="true">
              info
            </span>
            <span>{activeMeta.hint}</span>
          </p>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4" aria-live="polite">
          {activeTab === 'stays' ? (
            staysLoading ? (
              <DrawerSkeleton />
            ) : staysError ? (
              <DrawerError
                message={staysError}
                onRetry={() => void loadTabData('stays', searchTerm)}
              />
            ) : stays.length === 0 ? (
              <DrawerEmpty
                icon="hotel"
                title="Chưa tìm thấy cơ sở lưu trú phù hợp"
                subtitle="Thử từ khóa khác hoặc mở trang Lưu trú đầy đủ để xem thêm."
                href={fullPageHref}
                linkLabel="Mở trang Lưu trú đầy đủ"
                openLinksInNewTab={openLinksInNewTab}
              />
            ) : (
              <div className="space-y-3">
                {usedItineraryStaySuggestions && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1 text-[11px] font-bold text-[#174B4A]">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      auto_awesome
                    </span>
                    Gợi ý gần cung đường lịch trình của bạn
                  </div>
                )}

                <ul className="space-y-3">
                  {stays.map((stay) => {
                    const detailHref = itineraryQuery
                      ? `/stays/${stay.poiId}?${itineraryQuery}`
                      : `/stays/${stay.poiId}`;
                    const canPickStart = Boolean(onSelectStayAsStart) && canUseStayStartPoint(stay);

                    return (
                      <li
                        key={stay.poiId}
                        className="rounded-2xl border border-[#DCE2DD] bg-white p-3.5 shadow-2xs transition hover:border-[#174B4A]/50"
                      >
                        <div className="flex items-start gap-3">
                          <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#DCE2DD]/60 bg-[#E8F0EA]">
                            {stay.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={stay.imageUrl}
                                alt={stay.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#174B4A]">
                                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                                  hotel
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate text-sm font-bold text-[#1C2928]">
                                {stay.name}
                              </h3>
                              {stay.acceptingRequests && (
                                <span className="rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                                  Đang nhận YC
                                </span>
                              )}
                            </div>

                            <p className="mt-0.5 truncate text-xs text-[#5B6E69]">
                              {stay.address || 'Chưa cập nhật địa chỉ'}
                            </p>

                            {stay.description && (
                              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5B6E69]">
                                {stay.description}
                              </p>
                            )}

                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {onSelectStayAsStart && (
                                <button
                                  type="button"
                                  disabled={!canPickStart}
                                  onClick={() => {
                                    onSelectStayAsStart(stay);
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1 rounded-xl bg-[#174B4A] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#103B39] disabled:opacity-50"
                                >
                                  Chọn làm điểm đi
                                </button>
                              )}
                              <Link
                                href={detailHref}
                                {...linkTargetProps}
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                                  onSelectStayAsStart
                                    ? 'border border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A] hover:text-[#174B4A]'
                                    : 'bg-[#174B4A] text-white hover:bg-[#103B39]'
                                }`}
                              >
                                Xem chi tiết &amp; Hỏi phòng
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  {openLinksInNewTab ? 'open_in_new' : 'arrow_forward'}
                                </span>
                              </Link>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          ) : servicesLoading ? (
            <DrawerSkeleton />
          ) : servicesError ? (
            <DrawerError
              message={servicesError}
              onRetry={() => void loadTabData(activeTab, searchTerm)}
            />
          ) : services.length === 0 ? (
            <DrawerEmpty
              icon={activeTab === 'Vehicle' ? 'two_wheeler' : 'restaurant'}
              title={
                activeTab === 'Vehicle'
                  ? 'Chưa có dịch vụ thuê xe phù hợp'
                  : 'Chưa có nhà hàng phù hợp'
              }
              subtitle="Bạn có thể thử từ khóa khác hoặc mở trang Dịch vụ đầy đủ để khám phá thêm."
              href={fullPageHref}
              linkLabel="Mở trang Dịch vụ đầy đủ"
              openLinksInNewTab={openLinksInNewTab}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#5B6E69]">
                <span>
                  Hiển thị <strong className="text-[#1C2928]">{services.length}</strong>
                  {totalServices > services.length ? ` / ${totalServices}` : ''} dịch vụ
                </span>
              </div>

              <ul className="space-y-3">
                {services.map((service) => {
                  const unitLabel = PRICE_UNIT_LABELS[service.priceUnit] ?? '';
                  const detailHref = itineraryQuery
                    ? `/services/${service.id}?${itineraryQuery}`
                    : `/services/${service.id}`;

                  return (
                    <li
                      key={service.id}
                      className="rounded-2xl border border-[#DCE2DD] bg-white p-3.5 shadow-2xs transition hover:border-[#174B4A]/50"
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#DCE2DD]/60 bg-[#E8F0EA]">
                          {service.coverImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={service.coverImageUrl}
                              alt={service.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#174B4A]">
                              <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                                {activeTab === 'Vehicle' ? 'two_wheeler' : 'restaurant'}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="line-clamp-1 text-sm font-bold text-[#1C2928]">
                              {service.name}
                            </h3>
                            <span className="shrink-0 rounded-lg bg-[#E8F0EA] px-2 py-0.5 text-xs font-extrabold text-[#174B4A]">
                              {formatVnd(service.priceAmount)}
                              <span className="font-semibold text-[#5B6E69]">{unitLabel}</span>
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-xs font-medium text-[#5B6E69]">
                            {service.providerName}
                            {service.fulfilmentLocationLabel
                              ? ` · ${service.fulfilmentLocationLabel}`
                              : ''}
                          </p>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5B6E69]">
                            {service.capacity ? (
                              <span className="rounded-full bg-[#F7F5EF] px-2 py-0.5 font-semibold text-[#3B4E4A]">
                                {activeTab === 'Vehicle'
                                  ? `${service.capacity} chỗ/đơn vị`
                                  : `Tối đa ${service.capacity} khách`}
                              </span>
                            ) : null}
                            {service.refundableDepositAmount != null &&
                            service.refundableDepositAmount > 0 ? (
                              <span className="rounded-full bg-[#FDF2EC] px-2 py-0.5 font-semibold text-[#995436]">
                                Cọc {formatVnd(service.refundableDepositAmount)}
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <Link
                              href={detailHref}
                              {...linkTargetProps}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#174B4A] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#103B39]"
                            >
                              Xem chi tiết &amp; Đặt
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                {openLinksInNewTab ? 'open_in_new' : 'arrow_forward'}
                              </span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE2DD] bg-white px-5 py-3.5 text-xs">
          <Link
            href={requestsHref}
            {...linkTargetProps}
            className="inline-flex items-center gap-1 font-semibold text-[#5B6E69] transition hover:text-[#174B4A]"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              receipt_long
            </span>
            Yêu cầu của tôi
          </Link>
          <Link
            href={fullPageHref}
            {...linkTargetProps}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] px-3.5 py-2 font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#DAE8DF]"
          >
            Mở toàn trang Dịch vụ
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {openLinksInNewTab ? 'open_in_new' : 'arrow_forward'}
            </span>
          </Link>
        </div>
      </aside>
    </div>
  );

  return createPortal(drawer, document.body);
}

function DrawerSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex animate-pulse items-start gap-3 rounded-2xl border border-[#DCE2DD]/70 bg-white p-3.5"
        >
          <div className="h-20 w-24 shrink-0 rounded-xl bg-[#E8F0EA]" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 rounded bg-[#DCE2DD]" />
            <div className="h-3 w-4/5 rounded bg-[#E8F0EA]" />
            <div className="h-7 w-32 rounded-lg bg-[#DCE2DD]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function DrawerError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-[#FECDD3] bg-[#FDECEF] p-5 text-center">
      <p className="text-xs font-semibold text-[#991B1B]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-xl border border-[#991B1B]/20 bg-white px-3.5 py-1.5 text-xs font-bold text-[#991B1B] hover:bg-[#FFF5F6]"
      >
        Thử tải lại
      </button>
    </div>
  );
}

function DrawerEmpty({
  icon,
  title,
  subtitle,
  href,
  linkLabel,
  openLinksInNewTab,
}: {
  icon: string;
  title: string;
  subtitle: string;
  href: string;
  linkLabel: string;
  openLinksInNewTab: boolean;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#DCE2DD] bg-white px-5 py-10 text-center">
      <span className="material-symbols-outlined text-3xl text-[#7C8E89]" aria-hidden="true">
        {icon}
      </span>
      <p className="mt-2 text-sm font-bold text-[#1C2928]">{title}</p>
      <p className="mt-1 text-xs text-[#5B6E69]">{subtitle}</p>
      <Link
        href={href}
        {...(openLinksInNewTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="mt-4 inline-flex items-center gap-1 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
      >
        {linkLabel}
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          {openLinksInNewTab ? 'open_in_new' : 'arrow_forward'}
        </span>
      </Link>
    </div>
  );
}

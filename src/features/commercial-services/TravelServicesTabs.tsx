'use client';

import Link from 'next/link';
import { canAccessTravelerActions } from '@/features/auth/routing/roleNavigation';
import { useAuthContext } from '@/features/auth/session/useAuthContext';

import { myRequestsHref, type MyRequestsTab } from './myRequestsHref';

export type TravelServiceTab = MyRequestsTab;

interface TravelServicesTabsProps {
  active: TravelServiceTab;
  itineraryId?: number;
  /** On /services/requests the inner page owns the category tabs, so show a single back-to-catalog link and highlight "Yêu cầu của tôi". */
  mode?: 'catalog' | 'requests';
}

export function TravelServicesTabs({ active, itineraryId, mode = 'catalog' }: TravelServicesTabsProps) {
  const authContext = useAuthContext();
  const showTravelerRequests = canAccessTravelerActions(
    authContext ? 'authenticated' : 'unauthenticated',
    authContext,
  );
  const itineraryQuery = itineraryId ? `itineraryId=${itineraryId}` : '';
  const staysHref = itineraryId ? `/stays?${itineraryQuery}` : '/stays';
  const vehicleHref = itineraryId
    ? `/services?category=Vehicle&${itineraryQuery}`
    : '/services?category=Vehicle';
  const restaurantHref = itineraryId
    ? `/services?category=Restaurant&${itineraryQuery}`
    : '/services?category=Restaurant';
  const requestsHref = myRequestsHref(active, itineraryId);

  const tabs: { key: TravelServiceTab; label: string; icon: string; href: string; desc: string }[] = [
    {
      key: 'stays',
      label: 'Lưu trú',
      icon: 'hotel',
      href: staysHref,
      desc: 'Hỏi phòng trực tiếp',
    },
    {
      key: 'Vehicle',
      label: 'Thuê xe',
      icon: 'two_wheeler',
      href: vehicleHref,
      desc: 'Xe máy & ô tô tự lái',
    },
    {
      key: 'Restaurant',
      label: 'Nhà hàng',
      icon: 'restaurant',
      href: restaurantHref,
      desc: 'Đặt bàn theo khung giờ',
    },
  ];

  const activeTab = tabs.find((t) => t.key === active) ?? tabs[0];

  return (
    <div className="border-b border-[#DCE2DD] bg-[#FBF9F4]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <nav aria-label="Danh mục dịch vụ du lịch" className="flex flex-wrap items-center gap-2">
          {mode === 'requests' ? (
            <Link
              href={activeTab.href}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A]"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Danh mục dịch vụ</span>
            </Link>
          ) : (
            tabs.map((tab) => {
              const isActive = active === tab.key;
              return (
                <Link
                  key={tab.key}
                  href={tab.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={
                    isActive
                      ? 'inline-flex items-center gap-2 rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white shadow-2xs transition'
                      : 'inline-flex items-center gap-2 rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-sm font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A]'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </Link>
              );
            })
          )}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {itineraryId ? (
            <Link
              href={`/itinerary/${itineraryId}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] px-3.5 py-2 text-xs font-bold text-[#174B4A] transition hover:bg-[#DAE8DF]"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                route
              </span>
              Gắn với lịch trình #{itineraryId}
            </Link>
          ) : null}
          {showTravelerRequests && (
            <Link
              href={requestsHref}
              aria-current={mode === 'requests' ? 'page' : undefined}
              className={
                mode === 'requests'
                  ? 'inline-flex items-center gap-1.5 rounded-xl bg-[#174B4A] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition'
                  : 'inline-flex items-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A]'
              }
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                receipt_long
              </span>
              Yêu cầu của tôi
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

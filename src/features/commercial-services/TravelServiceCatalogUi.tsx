import Link from 'next/link';
import type { FormEvent, ReactNode } from 'react';

import { TravelServicesTabs, type TravelServiceTab } from './TravelServicesTabs';

/**
 * Shared layout pieces for the three Travel Services tabs (Lưu trú, Thuê xe, Nhà hàng) so the
 * catalogs and detail pages keep one look. Container follows DESIGN.md §4.2 (Public Content).
 */
export const TRAVEL_SERVICE_CONTAINER = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';
export const TRAVEL_SERVICE_SURFACE_CARD =
  'rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)]';
export const TRAVEL_SERVICE_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
export const TRAVEL_SERVICE_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-4 py-2.5 text-sm font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#FBF9F4] hover:text-[#174B4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 disabled:cursor-not-allowed disabled:opacity-50';
export const TRAVEL_SERVICE_CATALOG_GRID = 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3';

const INPUT_CLASS =
  'block w-full rounded-xl border border-[#BFC9C3] bg-white py-2.5 pl-9 pr-3.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';

/** Page frame: background, service tabs and the content container. */
export function TravelServicePage({
  active,
  itineraryId,
  children,
}: {
  active: TravelServiceTab;
  itineraryId?: number;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]">
      <TravelServicesTabs active={active} itineraryId={itineraryId} />
      <main className={`${TRAVEL_SERVICE_CONTAINER} py-8`}>{children}</main>
    </div>
  );
}

/** Catalog header: kicker pill, title, description and the search form. */
export function TravelServiceHero({
  icon,
  kicker,
  title,
  description,
  search,
}: {
  icon: string;
  kicker: string;
  title: string;
  description: ReactNode;
  search: {
    id: string;
    label: string;
    placeholder: string;
    value: string;
    maxLength?: number;
    submitLabel?: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
  };
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    search.onSubmit();
  }

  return (
    <section
      className={`${TRAVEL_SERVICE_SURFACE_CARD} overflow-hidden bg-gradient-to-br from-white via-[#F4F7F4] to-[#E8F0EA] p-6 sm:p-8`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A]">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {icon}
            </span>
            {kicker}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#1C2928] sm:text-3xl">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5B6E69]">{description}</p>
        </div>

        <form role="search" onSubmit={submit} className="flex w-full gap-2 lg:max-w-md">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={search.id} className="sr-only">
              {search.label}
            </label>
            <span
              className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#5B6E69]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id={search.id}
              type="search"
              value={search.value}
              maxLength={search.maxLength}
              onChange={(event) => search.onChange(event.target.value)}
              placeholder={search.placeholder}
              className={INPUT_CLASS}
            />
          </div>
          <button type="submit" className={`${TRAVEL_SERVICE_BTN_PRIMARY} shrink-0`}>
            {search.submitLabel ?? 'Tìm kiếm'}
          </button>
        </form>
      </div>
    </section>
  );
}

/** Line above the grid: result summary on the left, filters or "clear" on the right. */
export function TravelServiceResultsBar({ summary, children }: { summary: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[#5B6E69]">
      <span aria-live="polite">{summary}</span>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function TravelServiceFilterChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`rounded-full border px-3 py-1 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 ${
        pressed
          ? 'border-[#174B4A] bg-[#174B4A] text-white'
          : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#174B4A]'
      }`}
    >
      {children}
    </button>
  );
}

export function TravelServiceSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className={TRAVEL_SERVICE_CATALOG_GRID} role="status" aria-label="Đang tải danh sách">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="h-80 animate-pulse rounded-2xl border border-[#DCE2DD] bg-white" />
      ))}
    </div>
  );
}

export function TravelServiceEmptyState({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  return (
    <div className={`${TRAVEL_SERVICE_SURFACE_CARD} p-10 text-center`}>
      <span className="material-symbols-outlined text-[40px] text-[#7C8E89]" aria-hidden="true">
        {icon}
      </span>
      <h2 className="mt-3 text-base font-bold text-[#1C2928]">{title}</h2>
      <p className="mt-1 text-sm text-[#5B6E69]">{hint}</p>
    </div>
  );
}

export function TravelServiceErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2.5 rounded-2xl border border-[#FECDD3] bg-[#FDECEF] px-5 py-4 text-sm font-semibold text-[#991B1B]"
    >
      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
        error
      </span>
      <span>{message}</span>
    </div>
  );
}

export function TravelServiceStatusBadge({ open, label }: { open: boolean; label: string }) {
  return open ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0]/95 px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        check_circle
      </span>
      {label}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#CFD8D4] bg-[#EFF2F0]/95 px-2.5 py-1 text-[11px] font-bold text-[#475955]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        event_busy
      </span>
      {label}
    </span>
  );
}

/** One catalog card. The media area links to `href`; the body is free-form, the footer is pinned to the bottom. */
export function TravelServiceCard({
  href,
  imageUrl,
  imageAlt,
  fallbackIcon,
  fallbackLabel,
  badge,
  children,
  footer,
}: {
  href: string;
  imageUrl?: string | null;
  imageAlt: string;
  fallbackIcon: string;
  fallbackLabel: string;
  badge: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <li className={`${TRAVEL_SERVICE_SURFACE_CARD} flex flex-col overflow-hidden transition hover:border-[#174B4A]/40`}>
      <div className="relative h-44 overflow-hidden bg-gradient-to-br from-[#E8F0EA] via-[#F2EFE6] to-[#F7F5EF]">
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block h-full">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt={imageAlt} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full flex-col items-center justify-center px-4 text-center text-[#174B4A]">
              <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                {fallbackIcon}
              </span>
              <span className="mt-1 text-xs font-semibold text-[#5B6E69]">{fallbackLabel}</span>
            </span>
          )}
        </Link>
        <div className="absolute left-3 top-3">{badge}</div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        {children}
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFF2F0] pt-3">{footer}</div>
        </div>
      </div>
    </li>
  );
}

/** Title block shared by the cards: optional kicker, linked title, location, description. */
export function TravelServiceCardHeading({
  href,
  kicker,
  title,
  location,
  description,
}: {
  href: string;
  kicker?: string | null;
  title: string;
  location?: string | null;
  description?: string | null;
}) {
  return (
    <>
      {kicker ? <p className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">{kicker}</p> : null}
      <h2 className={`${kicker ? 'mt-1 ' : ''}line-clamp-2 text-base font-extrabold text-[#1C2928]`}>
        <Link href={href} className="transition hover:text-[#174B4A] focus-visible:underline focus-visible:outline-none">
          {title}
        </Link>
      </h2>
      {location ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs text-[#5B6E69]">
          <span className="material-symbols-outlined shrink-0 text-[15px]" aria-hidden="true">
            location_on
          </span>
          <span className="line-clamp-1">{location}</span>
        </p>
      ) : null}
      {description ? <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5B6E69]">{description}</p> : null}
    </>
  );
}

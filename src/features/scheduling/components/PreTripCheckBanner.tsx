import { PRE_TRIP_STORM_CODE, type PreTripCheckDto } from '../types/schedulingTypes';

interface PreTripCheckBannerProps {
  check: PreTripCheckDto;
  /** Owner, not navigating, and the itinerary comes from a scheduling request (a manual one cannot be adjusted). */
  canReplace: boolean;
  /** A storm at an outdoor stop: look for reviewed indoor places instead. */
  onFindIndoor: (itineraryItemId: number) => void;
  /** A closed or inactive place: the usual replace suggestions. */
  onFindReplacement: (itineraryItemId: number) => void;
}

/** `2026-12-10` -> `10/12`, by string so the day never shifts with the browser's time zone. */
function dayAndMonth(date: string): string {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

/**
 * TM-234: the stops at risk on the trip day (storm at an outdoor stop, closed or inactive place), with a way to swap
 * each one. Shows only what the backend flagged; it never edits the itinerary itself.
 */
export function PreTripCheckBanner({ check, canReplace, onFindIndoor, onFindReplacement }: PreTripCheckBannerProps) {
  if (check.stops.length === 0) return null;

  const heading = check.date ? `Lịch trình ngày ${dayAndMonth(check.date)} cần xem lại` : 'Lịch trình cần xem lại';

  return (
    <section
      role="region"
      aria-label="Kiểm tra trước chuyến đi"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-2xs"
    >
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-xl text-amber-700" aria-hidden="true">
          warning
        </span>
        <h2 className="text-sm font-bold text-[#1C2928]">{heading}</h2>
      </div>
      {!check.weatherAvailable && (
        <p className="mt-1 text-xs text-[#5B6E69]">Chưa kiểm tra được dự báo thời tiết; chỉ kiểm tra giờ mở cửa.</p>
      )}

      <ul className="mt-3 space-y-2">
        {check.stops.map((stop) => {
          const hasStorm = stop.risks.some((risk) => risk.code === PRE_TRIP_STORM_CODE);
          const hasClosure = stop.risks.some((risk) => risk.code !== PRE_TRIP_STORM_CODE);
          return (
            <li
              key={stop.itineraryItemId}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1C2928]">{stop.name}</p>
                {stop.risks.map((risk) => (
                  <p key={risk.code} className="text-xs text-amber-800">
                    {risk.text}
                  </p>
                ))}
              </div>
              {canReplace && (
                <div className="flex flex-wrap gap-2">
                  {hasStorm && (
                    <button
                      type="button"
                      aria-label={`Tìm điểm trong nhà thay ${stop.name}`}
                      onClick={() => onFindIndoor(stop.itineraryItemId)}
                      className="rounded-xl border border-[#C2D6CC] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
                    >
                      Tìm điểm trong nhà
                    </button>
                  )}
                  {hasClosure && (
                    <button
                      type="button"
                      aria-label={`Tìm điểm thay thế cho ${stop.name}`}
                      onClick={() => onFindReplacement(stop.itineraryItemId)}
                      className="rounded-xl border border-[#C2D6CC] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
                    >
                      Tìm điểm thay thế
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

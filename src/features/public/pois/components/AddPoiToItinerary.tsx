import { useId, useState } from 'react';
import Link from 'next/link';

import { ActionButton } from '@/components/ui/ActionButton';
import {
  getItineraryById,
  ItineraryHttpError,
  listMyItineraries,
  updateItineraryStops,
  type ItinerarySummaryDto,
} from '@/features/scheduling/services/schedulingApi';
import { currentStops } from '@/features/scheduling/utils/itineraryStops';
import { ROUTES } from '@/lib/routes';

const PAGE_SIZE = 20;

export function AddPoiToItinerary({ poiId, accessToken }: { poiId: number; accessToken?: string }) {
  const selectId = useId();
  const [opened, setOpened] = useState(false);
  const [itineraries, setItineraries] = useState<ItinerarySummaryDto[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);

  async function loadPage(nextPage: number) {
    setOpened(true);
    setLoading(true);
    setError(null);
    try {
      const result = await listMyItineraries(nextPage, PAGE_SIZE, { accessToken });
      const editable = result.items.filter((trip) =>
        trip.canManage && trip.schedulingRequestId !== null && trip.openNavigationSessionId === null
        && trip.status !== 'Completed' && trip.status !== 'Cancelled');
      setItineraries((previous) => nextPage === 1
        ? editable
        : [...previous, ...editable.filter((trip) => !previous.some((item) => item.itineraryId === trip.itineraryId))]);
      setPage(nextPage);
      setHasMore(result.items.length > 0 && nextPage * result.pageSize < result.totalCount);
    } catch (failure) {
      setError(failure instanceof ItineraryHttpError ? failure.message : 'Không thể tải lịch trình.');
    } finally {
      setLoading(false);
    }
  }

  async function addPoi() {
    if (!selectedId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const itinerary = await getItineraryById(Number(selectedId), { accessToken });
      if (!itinerary.canManage || itinerary.isNavigationInProgress || itinerary.schedulingRequestId === null
        || itinerary.status === 'Completed' || itinerary.status === 'Cancelled') {
        setError('Lịch trình này hiện không thể chỉnh sửa.');
        return;
      }
      const stops = currentStops(itinerary.items);
      if (stops.some((stop) => stop.poiId === poiId)) {
        setError('Địa điểm này đã có trong lịch trình.');
        return;
      }
      if (stops.length >= 20) {
        setError('Lịch trình đã có tối đa 20 điểm dừng.');
        return;
      }
      const saved = await updateItineraryStops(itinerary.itineraryId, [...stops, { poiId }], {
        accessToken, requireCurrentVersion: true,
      });
      setSavedId(saved.itineraryId);
    } catch (failure) {
      setError(failure instanceof ItineraryHttpError && failure.code === 'itinerary.version_changed'
        ? 'Lịch trình vừa thay đổi. Vui lòng thử lại.'
        : failure instanceof ItineraryHttpError ? failure.message : 'Chưa thêm được địa điểm. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  if (savedId !== null) {
    return (
      <p role="status" className="mt-4 text-sm text-brand-teal">
        Đã thêm địa điểm.{' '}
        <Link href={ROUTES.itinerary(savedId)} className="font-bold underline">Xem lịch trình đã cập nhật</Link>
      </p>
    );
  }

  if (!opened) {
    return <ActionButton type="button" className="mt-4" onClick={() => void loadPage(1)}>Thêm vào lịch trình</ActionButton>;
  }

  return (
    <div className="mt-4 space-y-3">
      {loading && <p role="status" className="text-sm">Đang tải lịch trình…</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {page > 0 && !hasMore && itineraries.length === 0 && (
        <p className="text-sm">Bạn chưa có lịch trình có thể chỉnh sửa.</p>
      )}
      {itineraries.length > 0 && (
        <div className="space-y-2">
          <label htmlFor={selectId} className="block text-sm font-semibold">Chọn lịch trình</label>
          <select
            id={selectId}
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            disabled={saving}
            className="min-h-11 w-full rounded-xl border border-brand-border bg-white px-3 text-sm"
          >
            <option value="">Chọn một lịch trình</option>
            {itineraries.map((trip) => {
              const baseTitle = trip.title?.trim() || `Lịch trình #${trip.itineraryId}`;
              const daySuffix =
                trip.tripId != null && trip.dayNo != null && trip.dayCount != null
                  ? ` (Ngày ${trip.dayNo}/${trip.dayCount})`
                  : '';
              return (
                <option key={trip.itineraryId} value={trip.itineraryId}>
                  {`${baseTitle}${daySuffix}`}
                </option>
              );
            })}
          </select>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {itineraries.length > 0 && (
          <ActionButton type="button" onClick={() => void addPoi()} disabled={!selectedId} loading={saving}>
            Lưu địa điểm
          </ActionButton>
        )}
        {(hasMore || (page === 0 && error)) && (
          <ActionButton type="button" variant="outline" disabled={saving} loading={loading} onClick={() => void loadPage(page + 1)}>
            {page === 0 ? 'Thử lại' : 'Tải thêm lịch trình'}
          </ActionButton>
        )}
      </div>
    </div>
  );
}

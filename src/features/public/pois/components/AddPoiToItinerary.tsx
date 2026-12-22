import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';

import { ActionButton } from '@/components/ui/ActionButton';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import {
  getItineraryById,
  ItineraryHttpError,
  listMyItineraries,
  updateItineraryStops,
  type ItinerarySummaryDto,
} from '@/features/scheduling/services/schedulingApi';
import {
  ACCEPTED_EDIT_TITLE,
  ACCEPTED_EDIT_WARNING,
  DRAFT_AGAIN_AFTER_SAVE,
} from '@/features/scheduling/utils/itineraryAcceptedCopy';
import { currentStops } from '@/features/scheduling/utils/itineraryStops';
import { ROUTES } from '@/lib/routes';

const PAGE_SIZE = 20;

export function AddPoiToItinerary({ poiId, accessToken, compact = false }: { poiId: number; accessToken?: string; compact?: boolean }) {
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
  const [savedWasAccepted, setSavedWasAccepted] = useState(false);
  const [askAccepted, setAskAccepted] = useState(false);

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

  async function addPoi(confirmed = false) {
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
      // Saving into an accepted itinerary makes a draft version, so ask first (the same question as its page).
      if (itinerary.status === 'Active' && !confirmed) {
        setAskAccepted(true);
        return;
      }
      const saved = await updateItineraryStops(itinerary.itineraryId, [...stops, { poiId }], {
        accessToken, requireCurrentVersion: true,
      });
      setSavedWasAccepted(itinerary.status === 'Active');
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
      <p
        role="status"
        onClick={compact ? (event) => event.stopPropagation() : undefined}
        className={compact ? 'text-xs font-medium text-[#006B5F]' : 'mt-4 text-sm text-brand-teal'}
      >
        Đã thêm địa điểm.{savedWasAccepted ? ` ${DRAFT_AGAIN_AFTER_SAVE}` : ''}{' '}
        <Link href={ROUTES.itinerary(savedId)} className="font-bold underline">Xem lịch trình đã cập nhật</Link>
      </p>
    );
  }

  if (!opened) {
    if (compact) {
      return (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            void loadPage(1);
          }}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-2.5 text-xs font-semibold text-[#174B4A] transition-colors hover:border-[#174B4A]/40 hover:bg-[#F3F7F4] focus-visible:ring-2 focus-visible:ring-brand-teal"
        >
          <span aria-hidden="true">+</span>
          Thêm vào lịch trình
        </button>
      );
    }
    return <ActionButton type="button" className="mt-4" onClick={() => void loadPage(1)}>Thêm vào lịch trình</ActionButton>;
  }

  return (
    <div
      onClick={compact ? (event) => event.stopPropagation() : undefined}
      className={compact ? 'order-last mt-2.5 w-full space-y-2 border-t border-[#ECEEEB] pt-2.5' : 'mt-4 space-y-3'}
    >
      {askAccepted && createPortal(
        <ConfirmationDialog
          title={ACCEPTED_EDIT_TITLE}
          cancelLabel="Hủy"
          confirmLabel="Lưu thay đổi"
          pendingLabel="Đang lưu..."
          pending={saving}
          onCancel={() => setAskAccepted(false)}
          onConfirm={() => {
            setAskAccepted(false);
            void addPoi(true);
          }}
        >
          <p className="font-semibold text-amber-900">{ACCEPTED_EDIT_WARNING}</p>
        </ConfirmationDialog>,
        document.body,
      )}
      {loading && <p role="status" className={compact ? 'text-xs text-[#5B6E69]' : 'text-sm'}>Đang tải lịch trình…</p>}
      {error && <p role="alert" className={compact ? 'text-xs text-rose-700' : 'text-sm text-rose-700'}>{error}</p>}
      {page > 0 && !hasMore && itineraries.length === 0 && (
        <p className={compact ? 'text-xs text-[#5B6E69]' : 'text-sm'}>Bạn chưa có lịch trình có thể chỉnh sửa.</p>
      )}
      {itineraries.length > 0 && (
        <div className="space-y-1.5">
          <label htmlFor={selectId} className={compact ? 'block text-xs font-semibold text-[#1C2928]' : 'block text-sm font-semibold'}>Chọn lịch trình</label>
          <select
            id={selectId}
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            disabled={saving}
            className={compact
              ? 'h-9 w-full rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 text-xs font-medium text-[#1C2928]'
              : 'min-h-11 w-full rounded-xl border border-brand-border bg-white px-3 text-sm'}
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
      <div className="flex flex-wrap items-center gap-2">
        {itineraries.length > 0 && (
          <ActionButton type="button" className={compact ? 'min-h-8 h-8 px-3 text-xs' : undefined} onClick={() => void addPoi()} disabled={!selectedId} loading={saving}>
            Lưu địa điểm
          </ActionButton>
        )}
        {(hasMore || (page === 0 && error)) && (
          <ActionButton type="button" className={compact ? 'min-h-8 h-8 px-3 text-xs' : undefined} variant="outline" disabled={saving} loading={loading} onClick={() => void loadPage(page + 1)}>
            {page === 0 ? 'Thử lại' : 'Tải thêm lịch trình'}
          </ActionButton>
        )}
        {compact && (
          <button
            type="button"
            onClick={() => setOpened(false)}
            className="ml-auto h-8 cursor-pointer rounded-lg px-2 text-xs font-semibold text-[#5B6E69] transition-colors hover:bg-[#F3F7F4] hover:text-[#1C2928]"
          >
            Đóng
          </button>
        )}
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';

import { availabilityClosedReason, getCommercialServiceAvailability } from './commercialServiceApi';
import { TravelServiceStatusBadge } from './TravelServiceCatalogUi';

type CardAvailability = 'loading' | 'open' | 'noSlots' | 'closed' | 'notBookable' | 'unknown';

const CLOSED_LABELS: Partial<Record<CardAvailability, string>> = {
  noSlots: 'Chưa có lịch trống',
  closed: 'Tạm ngừng nhận đặt',
  notBookable: 'Chưa nhận đặt trực tuyến',
};

/**
 * Catalog badge driven by the same availability API as the detail page, so a card never says
 * "Đang mở đặt" for a service whose detail page cannot take a request.
 */
export function ServiceAvailabilityBadge({ serviceId }: { serviceId: number }) {
  const [state, setState] = useState<CardAvailability>('loading');

  useEffect(() => {
    const controller = new AbortController();
    getCommercialServiceAvailability(serviceId, controller.signal)
      .then((slots) => {
        if (!controller.signal.aborted) setState(slots.some((slot) => slot.remainingQuantity > 0) ? 'open' : 'noSlots');
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState(availabilityClosedReason(error) ?? 'unknown');
      });
    return () => controller.abort();
  }, [serviceId]);

  if (state === 'open') return <TravelServiceStatusBadge open label="Đang mở đặt" />;
  const label = CLOSED_LABELS[state];
  // While loading, or when the check itself failed, claim nothing rather than guess.
  return label ? <TravelServiceStatusBadge open={false} label={label} /> : null;
}

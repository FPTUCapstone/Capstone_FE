'use client';

import { useEffect, useState } from 'react';

export function BookingContractDownload({ bookingId }: { bookingId: string }) {
  const url = `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/contract`;
  const [availableUrl, setAvailableUrl] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (response.ok && !controller.signal.aborted) setAvailableUrl(url);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [url]);

  if (availableUrl !== url) return null;
  return <a className="text-sm font-semibold text-[#103B39] underline" href={`${url}/pdf`} target="_blank" rel="noopener noreferrer">Xem hợp đồng PDF</a>;
}

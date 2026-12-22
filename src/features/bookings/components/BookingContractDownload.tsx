'use client';

import { useEffect, useState } from 'react';

const DEFAULT_CLASS_NAME =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#103B39]/30 bg-teal-50/70 px-6 py-3 text-xs font-bold text-[#103B39] transition hover:bg-teal-100/80';

export function BookingContractDownload({
  bookingId,
  className = DEFAULT_CLASS_NAME,
}: {
  bookingId: string;
  className?: string;
}) {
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
  return (
    <a
      className={className}
      href={`${url}/pdf`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className="material-symbols-outlined text-base" aria-hidden="true">description</span>
      <span>Xem hợp đồng PDF</span>
    </a>
  );
}

'use client';

import { useState } from 'react';

export function safeServiceImageUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}

export function TravelServiceCoverImage({
  imageUrl,
  alt,
  fallbackIcon,
  fallbackLabel,
  iconClassName = 'text-[34px]',
  emptyContainerClassName = 'flex h-full flex-col items-center justify-center px-4 text-center text-[#174B4A]',
}: {
  imageUrl?: string | null;
  alt: string;
  fallbackIcon: string;
  fallbackLabel?: string | null;
  iconClassName?: string;
  emptyContainerClassName?: string;
}) {
  const safeUrl = safeServiceImageUrl(imageUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (safeUrl && failedUrl !== safeUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={safeUrl}
        alt={alt}
        onError={() => setFailedUrl(safeUrl)}
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    <span className={emptyContainerClassName}>
      <span className={`material-symbols-outlined ${iconClassName}`} aria-hidden="true">
        {fallbackIcon}
      </span>
      {fallbackLabel ? (
        <span className="mt-1 line-clamp-1 max-w-full text-xs font-semibold text-[#5B6E69]">{fallbackLabel}</span>
      ) : null}
    </span>
  );
}


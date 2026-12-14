'use client';

import { useEffect, useState } from 'react';
import { getApiBase } from '@/lib/apiBase';
import { chatRequest } from '../services/travelGroupApi';

const PROTECTED_GROUP_AVATAR_PATH = /^\/(?:api\/v1\/)?(?:travel-groups|chat-groups)\/\d+\/avatar\/[^/?#]+$/i;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function avatarInitials(title: string): string {
  const parts = title.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  return (parts[0]?.slice(0, 2) || '?').toUpperCase();
}

export function safeAvatarUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  return null;
}

function resolveProtectedAvatarEndpoint(raw: string): string | null {
  if (PROTECTED_GROUP_AVATAR_PATH.test(raw)) {
    const apiBase = getApiBase();
    const baseHasPrefix = /\/api\/v1$/i.test(apiBase);
    const relative = raw.replace(/^\/api\/v1/i, '');
    return baseHasPrefix ? `${apiBase}${relative}` : `${apiBase.replace(/\/$/, '')}${raw.startsWith('/api/v1') ? raw : `/api/v1${relative}`}`;
  }
  return null;
}

export async function readAvatarFileAsBase64(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.');
  }
  if (!file.size || file.size > MAX_AVATAR_BYTES) {
    throw new Error('Ảnh nhóm tối đa 2 MB.');
  }
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function GroupAvatar({
  title,
  avatarUrl,
  sizeClass = 'size-11',
  textClass = 'text-sm',
}: {
  title: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
}) {
  const safe = safeAvatarUrl(avatarUrl);
  const protectedUrl = safe ? resolveProtectedAvatarEndpoint(safe) : null;
  const [blobState, setBlobState] = useState<{ src: string; objectUrl: string } | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!protectedUrl) return;
    const controller = new AbortController();
    let created = '';
    chatRequest<Blob>(protectedUrl, 'GET', undefined, controller.signal, undefined, 'blob')
      .then(blob => {
        if (controller.signal.aborted) return;
        created = URL.createObjectURL(blob);
        setBlobState({ src: protectedUrl, objectUrl: created });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedSrc(protectedUrl);
      });
    return () => {
      controller.abort();
      if (created) URL.revokeObjectURL(created);
    };
  }, [protectedUrl]);

  const effectiveUrl = protectedUrl
    ? (blobState?.src === protectedUrl ? blobState.objectUrl : null)
    : safe;
  const isFailed = (protectedUrl ? failedSrc === protectedUrl : safe != null && failedSrc === safe);

  if (effectiveUrl && !isFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={effectiveUrl}
        alt=""
        onError={() => setFailedSrc(protectedUrl ?? safe)}
        className={`${sizeClass} shrink-0 rounded-full border border-brand-border object-cover`}
      />
    );
  }

  return (
    <span
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-full bg-brand-lightTeal ${textClass} font-bold text-brand-navy`}
      aria-hidden="true"
    >
      {avatarInitials(title)}
    </span>
  );
}


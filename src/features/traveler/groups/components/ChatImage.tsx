'use client';

import { useEffect, useState } from 'react';
import { getApiBase } from '@/lib/apiBase';
import { chatRequest } from '../services/travelGroupApi';
import type { Thread } from './useMessenger';

const prefix = 'tripmate:chat-image:';
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const chatImageEndpoint = (thread: Thread) =>
  getApiBase() + '/' + (thread.kind === 'direct' ? 'direct-conversations' : thread.chatGroup ? 'chat-groups' : 'travel-groups') + '/' + thread.id + '/chat-images';

export function chatImageIds(content: string) {
  const ids = content.startsWith(prefix) ? content.slice(prefix.length).split(',') : [];
  return ids.length <= 5 && ids.every(id => idPattern.test(id)) ? ids : [];
}

export const chatImageContent = (ids: string[]) => prefix + ids.join(',');

export async function uploadChatImage(thread: Thread, files: File[]) {
  const images = await Promise.all(files.map(async file => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const chunks: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
    }
    return btoa(chunks.join(''));
  }));
  const result = await chatRequest<{ imageIds: string[] }>(chatImageEndpoint(thread) + '/batch', 'POST', { images });
  if (!Array.isArray(result.imageIds) || result.imageIds.length !== files.length ||
      !result.imageIds.every(id => typeof id === 'string' && idPattern.test(id))) throw new Error('Ảnh không hợp lệ.');
  return result.imageIds;
}

export function ChatImage({ thread, id }: { thread: Thread; id: string }) {
  const path = chatImageEndpoint(thread) + '/' + id;
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    chatRequest<Blob>(path, 'GET', undefined, controller.signal, undefined, 'blob').then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [path]);

  if (!url) return <p role="status">{failed ? 'Không tải được ảnh.' : 'Đang tải ảnh…'}</p>;
  return <>
    <button type="button" aria-label="Xem ảnh lớn" onClick={() => setLarge(true)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Ảnh trong cuộc trò chuyện" className="max-h-56 rounded-xl object-contain" />
    </button>
    {large && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onClose={() => setLarge(false)} className="m-auto max-h-[95dvh] max-w-[95vw] rounded-xl bg-brand-navy p-3 text-white backdrop:bg-black/75">
      <button type="button" autoFocus onClick={() => setLarge(false)} className="mb-2 block rounded-lg px-3 py-2">Đóng ảnh</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Ảnh kích thước lớn" className="max-h-[80dvh] max-w-full object-contain" />
    </dialog>}
  </>;
}
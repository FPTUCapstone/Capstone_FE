import { useState } from 'react';
import type { PoiDetail } from '../types/poi';

export function PoiActions({ detail }: { detail: PoiDetail }) {
  const [message, setMessage] = useState('');
  async function share() {
    const url = window.location.origin + '/pois/' + detail.id;
    try {
      if (navigator.share) { await navigator.share({ title: detail.name, url }); return; }
    } catch (error) { if (error instanceof Error && error.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); setMessage('Đã sao chép liên kết'); }
    catch { setMessage(url); }
  }
  return <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-bold">
    <a className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-white" target="_blank" rel="noopener noreferrer"
      href={'https://www.google.com/maps/dir/?api=1&destination=' + detail.latitude + ',' + detail.longitude}>Chỉ đường</a>
    <button type="button" className="min-h-11 rounded-xl border border-brand-border px-5 text-primary" onClick={share}>Chia sẻ</button>
    <span aria-live="polite" className="break-all">{message}</span>
  </div>;
}

'use client';

import Link from 'next/link';
import { itineraryStatusLabel } from '@/lib/displayLabels';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionButton } from '@/components/ui/ActionButton';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { loadRoutes, RouteApiError, routeMessages, transportLabels } from '../services/route-api';
import type { RouteList } from '../services/route-api';
import { takeRouteCreation } from '../services/route-creation-feedback';

export function RouteDirectoryView() {
  const [showSuccess, setShowSuccess] = useState(false);
  useEffect(() => {
    // Defer consumption until after mount so the Strict Mode effect probe cannot consume it.
    const frame = requestAnimationFrame(() => {
      const url = new URL(window.location.href);
      const token = url.searchParams.get('confirmation');
      setShowSuccess(takeRouteCreation(token));
      if (token) {
        url.searchParams.delete('confirmation');
        window.history.replaceState(null, '', url);
      }
    });
    const clear = () => { takeRouteCreation(); setShowSuccess(false); };
    const onRestore = (event: PageTransitionEvent) => { if (event.persisted) clear(); };
    window.addEventListener('popstate', clear);
    window.addEventListener('pageshow', onRestore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('popstate', clear);
      window.removeEventListener('pageshow', onRestore);
    };
  }, []);
  const [data, setData] = useState<RouteList | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadRoutes(page, controller.signal).then(value => {
      if (!controller.signal.aborted) { setData(value); setError(null); setLoading(false); }
    }, failure => { if (!controller.signal.aborted) { setError(failure instanceof RouteApiError ? failure.message : routeMessages.MSG127); setLoading(false); } });
    return () => controller.abort();
  }, [page, reload]);
  function navigate(next: number) { setLoading(true); setPage(next); }
  return <main className="mx-auto max-w-6xl space-y-6 pb-12 text-text-primary">
    <PageHeader
      title="Danh sách tuyến đường"
      description="Các tuyến nối địa điểm tham quan dùng để lập lịch trình và chỉ đường."
      actions={
        <Link href="/admin/routes/create" className="inline-flex min-h-10 items-center rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#174B4A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]">Tạo tuyến đường</Link>
      }
    />
    {showSuccess && <FeedbackAlert tone="success">{routeMessages.MSG139}</FeedbackAlert>}
    {error && <div className="space-y-3"><FeedbackAlert tone="error">{error}</FeedbackAlert><ActionButton variant="outline" onClick={() => { setLoading(true); setError(null); setReload(value => value + 1); }}>Thử tải lại</ActionButton></div>}
    {loading ? <p role="status">Đang tải tuyến đường…</p> : data && <section className="overflow-hidden rounded-2xl border border-border bg-surface" aria-label="Tuyến đường">
      {data.items.length === 0 ? <p className="p-6 text-text-secondary">Chưa có tuyến đường.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Danh sách tuyến đường</caption><thead className="bg-brand-surface text-text-secondary"><tr>{['Điểm đi', 'Điểm đến', 'Khoảng cách (km)', 'Thời gian (phút)', 'Phương tiện', 'Trạng thái', 'Thao tác'].map(label => <th key={label} scope="col" className="whitespace-nowrap p-4 font-semibold">{label}</th>)}</tr></thead><tbody>{data.items.map(route => <tr key={route.id} className="border-t border-border"><td className="p-4 font-medium">{route.fromPoiName}</td><td className="p-4">{route.toPoiName}</td><td className="p-4">{route.distanceKm}</td><td className="p-4">{route.estimatedDurationMinutes}</td><td className="p-4">{transportLabels[route.transportMode]}</td><td className="p-4"><span className="inline-flex items-center gap-1.5"><span>{itineraryStatusLabel(route.status)}</span>{route.requiresReview && <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-semibold text-amber-800" title={route.reviewFlagReason ?? 'Cần kiểm tra'}>Cần kiểm tra</span>}</span></td><td className="p-4"><Link href={`/admin/routes/${route.id}/edit`} aria-label={`Sửa tuyến từ ${route.fromPoiName} đến ${route.toPoiName}`} className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 py-1.5 text-xs font-bold text-[#103B39] transition hover:bg-brand-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]">Sửa</Link></td></tr>)}</tbody></table></div>}
      <nav aria-label="Phân trang tuyến đường" className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4"><p className="text-sm text-text-secondary">Trang {data.page} · {data.totalCount} tuyến đường</p><div className="flex gap-2"><ActionButton variant="outline" disabled={loading || page <= 1} onClick={() => navigate(page - 1)}>Trang trước</ActionButton><ActionButton variant="outline" disabled={loading || page * data.pageSize >= data.totalCount} onClick={() => navigate(page + 1)}>Trang sau</ActionButton></div></nav>
    </section>}
  </main>;
}

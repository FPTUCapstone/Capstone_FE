import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { getWeatherForecast } from '@/features/public/weather/services/weatherForecastApi';
import { fetchPois } from '../services/poiApi';
import { buildPoiQuery } from '../utils/poiQuery';
import type { PoiSummary } from '../types/poi';

type Place = Pick<PoiSummary, 'id' | 'name' | 'distanceKm'>;
export function nearby(id: number, rows: Place[]) {
  const seen = new Set([id, 5709, 5710, 5711]);
  return rows.filter(row => {
    if (seen.has(row.id) || row.distanceKm === null || row.distanceKm < 0 || row.distanceKm > 5) return false;
    seen.add(row.id);
    return true;
  }).slice(0, 6);
}

export function PoiNearby({ id, latitude, longitude }: Pick<PoiSummary, 'id' | 'latitude' | 'longitude'>) {
  const node = useRef<HTMLElement>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [temperature, setTemperature] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!node.current) return;
    const controller = new AbortController();
    let active = true;
    let timeout: number;
    function start() {
      const { signal } = controller;
      const query = buildPoiQuery({ search: '', categoryId: null, city: null, openNow: false, sort: 'distance', page: 1 },
        { latitude, longitude, maxDistanceKm: 5 });
      query.set('pageSize', '7');
      timeout = window.setTimeout(() => { controller.abort(); if (active) setFailed(true); }, 9000);
      function error() { if (active) setFailed(true); }
      void Promise.allSettled([
        fetchPois(query, signal).then(page => { if (!signal.aborted) setPlaces(nearby(id, page.items)); }).catch(error),
        getWeatherForecast({ latitude, longitude }, { signal }).then(data => {
          if (!signal.aborted) setTemperature(data.current.temperatureC);
        }).catch(error),
      ]).finally(() => window.clearTimeout(timeout));
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      if (active && entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); start(); }
    }, { rootMargin: '300px' });
    if (observer) observer.observe(node.current);
    else start();
    return () => { active = false; observer?.disconnect(); controller.abort(); window.clearTimeout(timeout); };
  }, [id, latitude, longitude, attempt]);
  return <section ref={node} className="mt-8 min-h-1">
    {temperature != null && <p className="rounded-xl bg-brand-lightTeal p-4 font-bold">Thời tiết hiện tại · {Math.round(temperature)} °C</p>}
    {places.length > 0 && <>
      <h2 className="mt-6 text-2xl font-bold">Các điểm gần đây</h2>
      <p className="text-sm text-brand-textSecondary">Khoảng cách đường chim bay</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{places.map(p => <li key={p.id}>
        <Link className="block rounded-2xl border border-brand-border p-4 font-bold hover:bg-brand-lightTeal" href={'/pois/' + p.id}>
          {p.name} · {p.distanceKm?.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km
        </Link></li>)}</ul>
    </>}
    {failed && <button type="button" className="min-h-11 text-sm font-bold text-primary underline"
      onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Thử tải lại thời tiết và địa điểm gần đây</button>}
  </section>;
}

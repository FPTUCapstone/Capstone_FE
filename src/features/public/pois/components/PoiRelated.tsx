import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isRecord } from '@/lib/typeGuards';

type Item = { name: string; href: string };

function links(raw: unknown, path: string): Item[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0,6).flatMap(row => isRecord(row) && typeof row.id === 'number' &&
    Number.isSafeInteger(row.id) && row.id > 0 && typeof row.name === 'string' && row.name.trim()
    ? [{ name: row.name, href: path + row.id }] : []);
}

export function PoiRelated({ id }: { id: number }) {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    void fetch('/api/pois/' + id + '/related', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted && isRecord(data)) setItems([
          ...links(data.tours, '/tours/'), ...links(data.services, '/services/'),
          ...(data.hasStay === true ? [{ name: 'Xem nơi lưu trú', href: '/stays/' + id }] : []),
        ]);
      }).catch(() => {}).finally(() => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [id]);
  if (!items.length) return null;
  return <section className="mt-8"><h2 className="text-2xl font-bold">Tour và dịch vụ tại đây</h2>
    <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map(item =>
      <li key={item.href}><Link href={item.href} className="block rounded-xl border border-brand-border p-4 font-bold text-primary hover:underline">
        {item.name}</Link></li>)}</ul>
  </section>;
}

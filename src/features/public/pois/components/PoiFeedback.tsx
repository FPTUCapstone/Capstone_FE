import { useEffect, useState } from 'react';
import { isRecord } from '@/lib/typeGuards';

type Comment = { author: string; rating: number; title: string; content: string; createdAtUtc: string };
type Feedback = { counts: number[]; recent: Comment[] };
type Props = { id: number; count: number; average: number };

function valid(value: unknown, count: number, average: number): value is Feedback {
  if (!isRecord(value) || !Array.isArray(value.counts) || value.counts.length !== 5 ||
      !value.counts.every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Array.isArray(value.recent) || value.recent.length > Math.min(count, 5)) return false;
  const total = value.counts.reduce((sum, n) => sum + n, 0);
  const score = value.counts.reduce((sum, n, i) => sum + n * (i + 1), 0);
  if (total !== count || Math.round(score * 10 / count) !== Math.round(average * 10)) return false;
  const remaining = [...value.counts];
  return value.recent.every(row => isRecord(row) && typeof row.rating === 'number' &&
    Number.isInteger(row.rating) && remaining[row.rating - 1]-- > 0 &&
    [row.author, row.title, row.content].every(s => typeof s === 'string' && s.trim()) &&
    typeof row.createdAtUtc === 'string' && Number.isFinite(Date.parse(row.createdAtUtc)));
}

export function PoiFeedback({ id, average, count }: Props) {
  const [result, setResult] = useState<Feedback | 'loading' | 'error' | 'stale'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setResult('error');
    }, 9000);
    void fetch('/api/pois/' + id + '/reviews', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted) setResult(data == null ? 'error' : valid(data, count, average) ? data : 'stale');
      })
      .catch(() => { if (!controller.signal.aborted) setResult('error'); })
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [id, average, count, attempt]);

  return <section aria-labelledby="tripmate-rating" className="mt-8 border-t border-brand-border pt-6">
    <h2 id="tripmate-rating" className="scroll-mt-24 text-2xl font-black tracking-tight">Đánh giá TripMate</h2>
    <div className="mt-4 grid items-center gap-5 rounded-2xl bg-brand-surface p-5 sm:grid-cols-[auto_1fr] sm:gap-10">
      <div>
        <strong className="text-4xl font-black text-primary">{average.toFixed(1).replace('.', ',')}</strong>
        <span className="text-sm text-brand-textSecondary"> / 5</span>
        <p className="mt-1 text-sm">{count.toLocaleString('vi-VN')} lượt đánh giá</p>
      </div>
      {result === 'loading' ? <p role="status">Đang tải đánh giá…</p> : result === 'stale' ?
        <button type="button" className="min-h-11 text-sm font-bold text-primary underline"
          onClick={() => window.location.reload()}>Tải lại trang để cập nhật điểm và nhận xét</button> : result === 'error' ?
        <button type="button" className="min-h-11 text-sm font-bold text-primary underline"
          onClick={() => { setResult('loading'); setAttempt(n => n + 1); }}>Thử lại để xem chi tiết đánh giá</button> :
        <ul className="space-y-1.5" aria-label="Phân bố số sao">
          {[5, 4, 3, 2, 1].map(stars => {
            const votes = result.counts[stars - 1];
            return <li key={stars} aria-label={stars + ' sao · ' + votes + ' lượt'}
              className="flex items-center gap-3 text-sm tabular-nums">
              <span>{stars} <span className="text-accent-text">★</span></span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-brand-border">
                <span className="block h-full rounded-full bg-primary" style={{ width: votes * 100 / count + '%' }} />
              </span>
              <span className="min-w-6 text-right">{votes.toLocaleString('vi-VN')}</span>
            </li>;
          })}
        </ul>}
    </div>
    {typeof result !== 'string' && (result.recent.length === 0 ?
      <p className="mt-4 text-sm text-brand-textSecondary">Chưa có nhận xét công khai cho địa điểm này.</p> :
      <div className="mt-6">
        <h3 className="text-lg font-bold">Nhận xét mới nhất</h3>
        <ul className="divide-y divide-brand-border">{result.recent.map((review, index) =>
          <li key={index} className="py-5 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <strong>{review.author === 'Traveler' ? 'Du khách' : review.author}</strong>
              <span aria-label={review.rating + ' sao'} className="text-accent-text">{'★'.repeat(review.rating)}</span>
              <time className="text-brand-textSecondary sm:ml-auto" dateTime={review.createdAtUtc}>
                {new Date(review.createdAtUtc).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </time>
            </div>
            <h4 className="mt-3 font-bold">{review.title}</h4>
            <p className="mt-1 whitespace-pre-line leading-7">{review.content}</p>
          </li>)}</ul>
      </div>)}
  </section>;
}

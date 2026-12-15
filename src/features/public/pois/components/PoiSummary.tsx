import type { PoiDetail } from '../types/poi';
import { formatReviewCount } from '../utils/poiPresentation';

export function PoiSummary({ detail }: { detail: PoiDetail }) {
  const score = detail.averageRating?.toFixed(1).replace('.', ',');
  return <div className="flex w-fit items-center gap-3 rounded-2xl bg-brand-surface px-4 py-3">
    <span className="rounded-xl bg-primary px-3 py-2 text-xl font-bold text-white">{score ?? '—'}</span>
    <div>
      {detail.averageRating !== null && <span role="img" aria-label={'TripMate ' + score + ' trên 5 sao'}
        className="relative inline-block whitespace-nowrap text-brand-border">
        <span aria-hidden="true">★★★★★</span>
        <span aria-hidden="true" className="absolute inset-y-0 left-0 overflow-hidden text-accent-text"
          style={{ width: Math.min(100, detail.averageRating * 20) + '%' }}>★★★★★</span>
      </span>}
      <p className="text-xs font-semibold text-brand-textSecondary">TripMate · {detail.reviewCount > 0 && detail.averageRating !== null
        ? <a href="#tripmate-rating" className="underline underline-offset-2">{formatReviewCount(detail.reviewCount)} lượt đánh giá</a>
        : 'Chưa có đánh giá'}</p>
    </div>
  </div>;
}

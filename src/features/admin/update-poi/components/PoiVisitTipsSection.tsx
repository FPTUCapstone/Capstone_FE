'use client';

import { useState } from 'react';

import { submitPoiVisitTips, UpdatePoiApiError } from '../services/update-poi-api';
import type { AdminPoiDetail } from '../types/update-poi';

interface PoiVisitTipsSectionProps {
  poiId: string;
  detail: AdminPoiDetail;
  disabled: boolean;
  /** Called with the refreshed detail so the main form keeps the new version token. */
  onSaved: (detail: AdminPoiDetail) => void;
  /** Called when the version is stale, so the page can offer to reload. */
  onStale: () => void;
}

export const VISIT_TIPS_MAX_LENGTH = 1000;
const TIPS_ERROR = `Mẹo tham quan tối đa ${VISIT_TIPS_MAX_LENGTH} ký tự.`;

/**
 * Practical visiting tips of a POI (best time, what to bring, getting around). Saved through its own
 * endpoint, apart from the main form, so it never overwrites the master data and the main draft is kept.
 */
export function PoiVisitTipsSection({ poiId, detail, disabled, onSaved, onStale }: PoiVisitTipsSectionProps) {
  const [tips, setTips] = useState(detail.visitTips ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const dirty = tips.trim() !== (detail.visitTips ?? '');

  const save = async () => {
    if (saving || disabled) return;
    setMessage(null);
    if (tips.trim().length > VISIT_TIPS_MAX_LENGTH) {
      setError(TIPS_ERROR);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await submitPoiVisitTips(poiId, {
        visitTips: tips.trim() || null,
        expectedUpdatedAtUtc: detail.updatedAtUtc,
      });
      setTips(saved.visitTips ?? '');
      setMessage({ kind: 'success', text: 'Đã lưu mẹo tham quan.' });
      onSaved(saved);
    } catch (caught) {
      const apiError = caught instanceof UpdatePoiApiError ? caught : new UpdatePoiApiError('unconfirmed', 0);
      if (apiError.kind === 'validation') setError(TIPS_ERROR);
      if (apiError.kind === 'stale') onStale();
      setMessage({ kind: 'error', text: apiError.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="poi-visit-tips-heading" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
      <div className="mb-4">
        <h2 id="poi-visit-tips-heading" className="text-base font-bold text-[#1C2928]">Mẹo tham quan</h2>
        <p className="mt-1 text-xs text-[#5B6E69]">
          Lời khuyên thực tế cho du khách: thời điểm nên đi, cần mang gì, gửi xe, trang phục. Không ghi giá vé hay giờ mở cửa
          (đã có ở mục riêng). Lưu riêng, không ảnh hưởng tới các thay đổi khác trong biểu mẫu.
        </p>
      </div>
      <label className="block text-xs font-semibold text-[#1C2928]">
        Nội dung
        <textarea
          value={tips}
          rows={5}
          disabled={disabled || saving}
          onChange={(event) => { setTips(event.target.value); setError(null); setMessage(null); }}
          maxLength={VISIT_TIPS_MAX_LENGTH + 200}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'poi-visit-tips-error' : 'poi-visit-tips-count'}
          className="mt-1 block w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2.5 text-sm text-[#1C2928] outline-none transition focus:border-[#103B39] focus:ring-2 focus:ring-[#103B39]/15 disabled:bg-[#F7F5EF] disabled:text-[#5B6E69]"
        />
        <span id="poi-visit-tips-count" className="mt-1 block text-right font-normal text-[#5B6E69]">
          {tips.trim().length}/{VISIT_TIPS_MAX_LENGTH}
        </span>
        {error ? <span id="poi-visit-tips-error" className="mt-1 block font-normal text-red-700">{error}</span> : null}
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={disabled || saving || !dirty}
          className="inline-flex min-h-10 items-center rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
        >
          {saving ? 'Đang lưu mẹo tham quan...' : 'Lưu mẹo tham quan'}
        </button>
        {message ? (
          <p role={message.kind === 'error' ? 'alert' : 'status'} className={`text-xs font-semibold ${message.kind === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}

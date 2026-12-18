'use client';

import { useState } from 'react';
import { googleMapsDestination, validGoogleMapsLink, validPlaceId } from '@/lib/poiGoogleMaps';

import { submitPoiContact, UpdatePoiApiError } from '../services/update-poi-api';
import type { AdminPoiDetail } from '../types/update-poi';

interface PoiContactSectionProps {
  poiId: string;
  detail: AdminPoiDetail;
  disabled: boolean;
  /** Called with the refreshed detail so the main form keeps the new version token. */
  onSaved: (detail: AdminPoiDetail) => void;
  /** Called when the version is stale, so the page can offer to reload. */
  onStale: () => void;
}

type FieldErrors = { phoneNumber?: string; websiteUrl?: string };

const PHONE_ERROR = 'Số điện thoại cần 6–15 chữ số, chỉ dùng thêm dấu +, khoảng trắng, chấm, gạch ngang hoặc ngoặc.';
const WEBSITE_ERROR = 'Website phải là địa chỉ đầy đủ bắt đầu bằng https:// hoặc http://.';

/** Mirrors the backend rules so most mistakes are caught before the request. */
export function validateContact(phone: string, website: string): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedPhone = phone.trim();
  if (trimmedPhone) {
    const digits = trimmedPhone.replace(/\D/g, '').length;
    if (trimmedPhone.length > 30 || digits < 6 || digits > 15 || /[^\d+ .\-()]/.test(trimmedPhone)
      || trimmedPhone.indexOf('+', 1) >= 0) {
      errors.phoneNumber = PHONE_ERROR;
    }
  }
  const trimmedWebsite = website.trim();
  if (trimmedWebsite) {
    let valid = false;
    try {
      const url = new URL(trimmedWebsite);
      valid = (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname)
        && !url.username && trimmedWebsite.length <= 500;
    } catch {
      valid = false;
    }
    if (!valid) errors.websiteUrl = WEBSITE_ERROR;
  }
  return errors;
}

/**
 * Public phone and website of a POI. Saved through its own endpoint, apart from the main form, so it never
 * clears or overwrites the master data and the main draft is kept.
 */
export function PoiContactSection({ poiId, detail, disabled, onSaved, onStale }: PoiContactSectionProps) {
  const [phone, setPhone] = useState(detail.phoneNumber ?? '');
  const [website, setWebsite] = useState(detail.websiteUrl ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [link, setLink] = useState(detail.googleMapsUrl ?? '');
  const [placeId, setPlaceId] = useState(detail.googlePlaceId ?? '');
  const url = link.trim();
  const place = placeId.trim();
  const invalidLink = Boolean(url && !validGoogleMapsLink(url));
  const invalidPlace = Boolean(place && !validPlaceId(place));
  const mapsChanged = url !== (detail.googleMapsUrl ?? '') || place !== (detail.googlePlaceId ?? '');
  const dirty = mapsChanged || phone.trim() !== (detail.phoneNumber ?? '') || website.trim() !== (detail.websiteUrl ?? '');
  const suggested = detail.suggestedGoogleMapsUrl;
  const preview = googleMapsDestination({
    ...detail, googleMapsUrl: url || (place ? null : suggested), googlePlaceId: place,
  });

  const save = async () => {
    if (saving || disabled) return;
    const validation = validateContact(phone, website);
    setErrors(validation);
    setMessage(null);
    if (validation.phoneNumber || validation.websiteUrl || invalidLink || invalidPlace) return;
    setSaving(true);
    try {
      const saved = await submitPoiContact(poiId, {
        phoneNumber: phone.trim() || null,
        websiteUrl: website.trim() || null,
        ...(mapsChanged ? { googleMaps: { url: url || null, placeId: place || null } } : {}),
        expectedUpdatedAtUtc: detail.updatedAtUtc,
      });
      setPhone(saved.phoneNumber ?? '');
      setWebsite(saved.websiteUrl ?? '');
      setLink(saved.googleMapsUrl ?? '');
      setPlaceId(saved.googlePlaceId ?? '');
      setMessage({ kind: 'success', text: 'Đã lưu thông tin liên hệ.' });
      onSaved(saved);
    } catch (error) {
      const apiError = error instanceof UpdatePoiApiError ? error : new UpdatePoiApiError('unconfirmed', 0);
      if (apiError.kind === 'validation') {
        const keys = Object.keys(apiError.errors).map((key) => key.toLowerCase());
        setErrors({
          ...(keys.some((key) => key.includes('phone')) ? { phoneNumber: PHONE_ERROR } : {}),
          ...(keys.some((key) => key.includes('website')) ? { websiteUrl: WEBSITE_ERROR } : {}),
        });
      }
      if (apiError.kind === 'stale') onStale();
      setMessage({ kind: 'error', text: apiError.message });
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'mt-1 block w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2.5 text-sm text-[#1C2928] outline-none transition focus:border-[#103B39] focus:ring-2 focus:ring-[#103B39]/15 disabled:bg-[#F7F5EF] disabled:text-[#5B6E69]';

  return (
    <section aria-labelledby="poi-contact-heading" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
      <div className="mb-4">
        <h2 id="poi-contact-heading" className="text-base font-bold text-[#1C2928]">Thông tin liên hệ</h2>
        <p className="mt-1 text-xs text-[#5B6E69]">
          Hiển thị trên trang chi tiết công khai. Lưu riêng, không ảnh hưởng tới các thay đổi khác trong biểu mẫu.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-[#1C2928]">
          Số điện thoại
          <input
            type="tel"
            value={phone}
            disabled={disabled || saving}
            onChange={(event) => { setPhone(event.target.value); setErrors((prev) => ({ ...prev, phoneNumber: undefined })); setMessage(null); }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void save(); } }}
            placeholder="+84 236 3822 456"
            maxLength={30}
            aria-invalid={Boolean(errors.phoneNumber)}
            aria-describedby={errors.phoneNumber ? 'poi-contact-phone-error' : undefined}
            className={inputClass}
          />
          {errors.phoneNumber ? <span id="poi-contact-phone-error" className="mt-1 block font-normal text-red-700">{errors.phoneNumber}</span> : null}
        </label>
        <label className="block text-xs font-semibold text-[#1C2928]">
          Website
          <input
            type="url"
            value={website}
            disabled={disabled || saving}
            onChange={(event) => { setWebsite(event.target.value); setErrors((prev) => ({ ...prev, websiteUrl: undefined })); setMessage(null); }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void save(); } }}
            placeholder="https://"
            maxLength={500}
            aria-invalid={Boolean(errors.websiteUrl)}
            aria-describedby={errors.websiteUrl ? 'poi-contact-website-error' : undefined}
            className={inputClass}
          />
          {errors.websiteUrl ? <span id="poi-contact-website-error" className="mt-1 block font-normal text-red-700">{errors.websiteUrl}</span> : null}
        </label>
      </div>
      <fieldset disabled={disabled || saving} className="mt-5 min-w-0 border-t border-brand-border pt-3">
        <legend className="pr-3 text-sm font-bold">Google Maps</legend>
        <p className="text-sm text-brand-textSecondary">
          Ưu tiên liên kết đã nhập, sau đó đến Place ID. Để trống cả hai để dùng
          {suggested && validGoogleMapsLink(suggested) ? ' liên kết có sẵn trong danh mục.' : ' tọa độ địa điểm.'}
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="poi-map-url" className="text-xs font-semibold">Liên kết Google Maps</label>
            <input id="poi-map-url" type="url" value={link} maxLength={2048} className={inputClass}
              placeholder="https://maps.app.goo.gl/…" aria-invalid={invalidLink}
              onChange={event => { setLink(event.target.value); setMessage(null); }} />
            {invalidLink && <p role="alert" className="text-sm text-red-700">Dùng liên kết địa điểm HTTPS của Google Maps.</p>}
          </div>
          <div>
            <label htmlFor="poi-map-id" className="text-xs font-semibold">Google Place ID</label>
            <input id="poi-map-id" value={placeId} maxLength={255} className={inputClass}
              placeholder="ChIJ…" aria-invalid={invalidPlace}
              onChange={event => { setPlaceId(event.target.value); setMessage(null); }} />
            {invalidPlace && <p role="alert" className="text-sm text-red-700">Chỉ dùng chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.</p>}
          </div>
        </div>
        {!invalidLink && !invalidPlace && <a href={preview} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-primary underline">Xem trên Google Maps</a>}
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={disabled || saving || !dirty}
          className="inline-flex min-h-10 items-center rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
        >
          {saving ? 'Đang lưu liên hệ...' : 'Lưu liên hệ'}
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

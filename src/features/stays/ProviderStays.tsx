'use client';

import Link from 'next/link';
import { errorText } from '@/lib/vietnameseText';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  countStayNights,
  formatStayDate,
  STAY_DIRECT_EXCHANGE_NOTICE,
  stayLocationText,
  stayRequest,
  stayStatus,
  type StayFacility,
  type StayInquiry,
} from './stayApi';
import { OfferCard } from './OfferCard';
import { OfferComposer } from './OfferComposer';
import { useStayPages } from './useStayPages';

const CARD_CLASS =
  'rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)] sm:p-6';
const TEXTAREA_CLASS =
  'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50';
const BTN_DANGER =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-4 py-2.5 text-sm font-bold text-[#991B1B] transition hover:bg-[#FDECEF] disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A] disabled:opacity-50';

const QUICK_DECLINE_REASONS = [
  'Hết phòng ngày khách chọn',
  'Không đủ số phòng yêu cầu',
  'Tạm ngưng nhận khách dịp này',
] as const;

type ResponseMode = 'quote' | 'reply' | 'decline';

function OperatorStatusBadge({
  status,
  offerAccepted,
}: {
  status: StayInquiry['status'];
  offerAccepted?: boolean;
}) {
  if (offerAccepted) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          verified
        </span>
        Khách đã chấp nhận
      </span>
    );
  }
  if (status === 'Replied') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          mark_chat_read
        </span>
        {stayStatus.Replied}
      </span>
    );
  }
  if (status === 'Declined') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FDECEF] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          cancel
        </span>
        {stayStatus.Declined}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-bold text-[#92400E]">
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        schedule
      </span>
      {stayStatus.Sent}
    </span>
  );
}

function ListingEditor({
  facility,
  onUpdated,
}: {
  facility: StayFacility;
  onUpdated?: (updated: StayFacility) => void;
}) {
  const [published, setPublished] = useState(facility.published);
  const [accepting, setAccepting] = useState(facility.acceptingRequests);
  const [imageUrl, setImageUrl] = useState<string | null>(facility.imageUrl ?? null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function handlePhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ ok: false, text: 'Ảnh vượt quá 5 MB. Vui lòng chọn ảnh nhỏ hơn.' });
      event.target.value = '';
      return;
    }
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      const response = await fetch(`/api/provider/stays/listings/${facility.poiId}/photo`, {
        method: 'POST',
        body: formData,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && typeof payload.title === 'string' && payload.title.trim()
            ? payload.title.trim()
            : 'Không thể tải ảnh lên lúc này. Vui lòng thử lại.';
        throw new Error(message);
      }
      if (payload && typeof payload === 'object' && typeof payload.poiId === 'number') {
        const updated = payload as StayFacility;
        setImageUrl(updated.imageUrl ?? null);
        onUpdated?.(updated);
      } else if (payload && typeof payload.imageUrl === 'string') {
        setImageUrl(payload.imageUrl);
        onUpdated?.({ ...facility, published, acceptingRequests: accepting, imageUrl: payload.imageUrl });
      }
      setFeedback({ ok: true, text: 'Đã cập nhật ảnh đại diện cho cơ sở lưu trú.' });
    } catch (reason) {
      setFeedback({ ok: false, text: errorText(reason, 'Không tải được ảnh. Vui lòng thử lại.') });
    } finally {
      setUploadingPhoto(false);
      event.target.value = '';
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await stayRequest<StayFacility>(`/api/provider/stays/listings/${facility.poiId}`, {
        method: 'PUT',
        body: JSON.stringify({
          description: values.get('description'),
          published: values.has('published'),
          acceptingRequests: values.has('acceptingRequests'),
        }),
      });
      setPublished(updated.published);
      setAccepting(updated.acceptingRequests);
      if (updated.imageUrl !== undefined) {
        setImageUrl(updated.imageUrl ?? null);
      }
      onUpdated?.(updated);
      setFeedback({ ok: true, text: 'Đã lưu cập nhật bài cơ sở lưu trú.' });
    } catch (reason) {
      setFeedback({ ok: false, text: errorText(reason, 'Không lưu được thay đổi. Vui lòng thử lại.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={`${CARD_CLASS} space-y-4`} onSubmit={save}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF1ED] pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                verified
              </span>
              Đã được nhân viên xác minh
            </span>
            <span className="font-mono text-xs text-[#5B6E69]">Địa điểm #{facility.poiId}</span>
          </div>
          <h3 className="mt-2 font-display text-lg font-bold text-[#1C2928]">{facility.name}</h3>
          {facility.address && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5B6E69]">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                location_on
              </span>
              {facility.address}
            </p>
          )}
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
            accepting
              ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]'
              : 'border-[#CFD8D4] bg-[#EFF2F0] text-[#475955]'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {accepting ? 'check_circle' : 'event_busy'}
          </span>
          {accepting ? 'Đang nhận yêu cầu' : 'Chưa mở nhận yêu cầu'}
        </span>
      </div>

      {/* Ảnh đại diện cơ sở lưu trú */}
      <div className="space-y-2.5 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#1C2928]">Ảnh đại diện cơ sở lưu trú</p>
            <p className="text-[11px] text-[#5B6E69]">
              Hỗ trợ JPG, PNG, WebP (tối đa 5 MB). Ảnh hiển thị công khai trên trang Lưu trú cho du khách.
            </p>
          </div>
          <label
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#174B4A] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#E8F0EA] ${
              uploadingPhoto || busy ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              upload
            </span>
            <span>{uploadingPhoto ? 'Đang tải ảnh…' : imageUrl ? 'Đổi ảnh đại diện' : 'Tải ảnh cơ sở'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingPhoto || busy}
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </label>
        </div>

        {imageUrl ? (
          <div className="h-44 w-full overflow-hidden rounded-xl border border-[#DCE2DD] bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt={facility.name} className="h-full w-full object-cover" />
          </div>
        ) : (
          <div className="flex h-28 flex-col items-center justify-center rounded-xl border border-dashed border-[#C2D6CC] bg-white text-xs text-[#5B6E69]">
            <span className="material-symbols-outlined text-[26px] text-[#8E9E9B]" aria-hidden="true">
              add_photo_alternate
            </span>
            <span className="mt-1">Chưa có ảnh hiển thị — tải ảnh để du khách dễ nhận diện cơ sở của bạn</span>
          </div>
        )}
      </div>

      {/* Bật / Tắt công bố & nhận yêu cầu */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label
          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
            accepting
              ? 'border-[#C2D6CC] bg-[#E8F0EA]/70'
              : 'border-[#CFD8D4] bg-[#EFF2F0]/70'
          }`}
        >
          <div>
            <span className="block text-sm font-bold text-[#1C2928]">Mở nhận yêu cầu lưu trú</span>
            <span className="mt-0.5 block text-xs text-[#5B6E69]">
              {accepting
                ? 'Du khách có thể gửi yêu cầu trực tiếp trên Web.'
                : 'Hiển thị nhãn "Chưa mở nhận yêu cầu".'}
            </span>
          </div>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              name="acceptingRequests"
              type="checkbox"
              checked={accepting}
              onChange={(event) => {
                const next = event.target.checked;
                setAccepting(next);
                if (next && !published) setPublished(true);
              }}
              className="peer sr-only"
            />
            <span className="h-6 w-11 rounded-full bg-[#BFC9C3] transition-colors peer-checked:bg-[#174B4A] peer-focus-visible:ring-2 peer-focus-visible:ring-[#174B4A]/30" />
            <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
          </span>
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-3.5">
          <div>
            <span className="block text-sm font-bold text-[#1C2928]">Công bố bài lưu trú</span>
            <span className="mt-0.5 block text-xs text-[#5B6E69]">
              Hiển thị bài giới thiệu cơ sở trên trang Lưu trú.
            </span>
          </div>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              name="published"
              type="checkbox"
              checked={published}
              onChange={(event) => {
                const next = event.target.checked;
                setPublished(next);
                if (!next && accepting) setAccepting(false);
              }}
              className="peer sr-only"
            />
            <span className="h-6 w-11 rounded-full bg-[#BFC9C3] transition-colors peer-checked:bg-[#174B4A] peer-focus-visible:ring-2 peer-focus-visible:ring-[#174B4A]/30" />
            <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
          </span>
        </label>
      </div>

      <div>
        <label htmlFor={`listing-desc-${facility.poiId}`} className="block text-xs font-bold text-[#1C2928]">
          Giới thiệu cơ sở lưu trú
        </label>
        <textarea
          id={`listing-desc-${facility.poiId}`}
          className={`${TEXTAREA_CLASS} min-h-[96px]`}
          name="description"
          maxLength={2000}
          defaultValue={facility.description ?? ''}
          placeholder="Mô tả vị trí, tiện ích, giờ nhận/trả phòng và kênh liên hệ trực tiếp..."
        />
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]'
              : 'border-[#FECDD3] bg-[#FDECEF] text-[#991B1B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {published ? (
          <Link href={`/stays/${facility.poiId}`} target="_blank" className={BTN_SECONDARY}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              open_in_new
            </span>
            Xem trang công khai
          </Link>
        ) : (
          <span />
        )}
        <button type="submit" className={BTN_PRIMARY} disabled={busy || uploadingPhoto}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            save
          </span>
          {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}

function InquiryReply({
  initial,
  defaultExpanded = false,
  onUpdated,
}: {
  initial: StayInquiry;
  defaultExpanded?: boolean;
  onUpdated?: (updated: StayInquiry) => void;
}) {
  const [inquiry, setInquiry] = useState(initial);
  const [replyText, setReplyText] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [busyAction, setBusyAction] = useState<'reply' | 'decline' | null>(null);
  const [error, setError] = useState('');
  const [copiedContact, setCopiedContact] = useState(false);

  const hasAcceptedOffer = inquiry.offer?.status === 'Accepted';
  const hasOpenOffer = inquiry.offer?.status === 'Open';
  const canSendQuote = inquiry.status !== 'Declined' && !hasAcceptedOffer;
  const canSendTextReply = inquiry.status === 'Sent';
  const canDecline = inquiry.status !== 'Declined' && !hasAcceptedOffer;

  const [panelMode, setPanelMode] = useState<ResponseMode | null>(() =>
    defaultExpanded && inquiry.status === 'Sent' ? 'quote' : null,
  );
  const [quoteMounted, setQuoteMounted] = useState(() => defaultExpanded && inquiry.status === 'Sent');
  const nights = countStayNights(inquiry.arrival, inquiry.departure);

  function openPanel(mode: ResponseMode) {
    setError('');
    if (mode === 'quote') setQuoteMounted(true);
    setPanelMode(mode);
  }

  function closePanel() {
    setError('');
    setPanelMode(null);
    setQuoteMounted(false);
  }

  async function copyContact() {
    try {
      await navigator.clipboard.writeText(inquiry.contact);
      setCopiedContact(true);
      window.setTimeout(() => setCopiedContact(false), 1800);
    } catch {
      // Clipboard API may be blocked in non-HTTPS contexts.
    }
  }

  async function submitDecision(declined: boolean) {
    const trimmed = (declined ? declineReason : replyText).trim();
    if (!trimmed) {
      setError(
        declined
          ? 'Vui lòng nhập lý do từ chối để thông báo tới khách hàng.'
          : 'Vui lòng nhập nội dung phản hồi cho khách hàng.',
      );
      return;
    }
    setBusyAction(declined ? 'decline' : 'reply');
    setError('');
    try {
      const updated = await stayRequest<StayInquiry>(`/api/provider/stays/inquiries/${inquiry.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply: trimmed, declined }),
      });
      setInquiry(updated);
      if (declined) {
        setDeclineReason('');
      } else {
        setReplyText('');
      }
      setPanelMode(null);
      onUpdated?.(updated);
    } catch (reason) {
      setError(errorText(reason, declined ? 'Không từ chối được yêu cầu. Vui lòng thử lại.' : 'Không gửi được phản hồi. Vui lòng thử lại.'));
    } finally {
      setBusyAction(null);
    }
  }

  const activeMode: ResponseMode | null =
    panelMode === 'reply' && !canSendTextReply
      ? canSendQuote
        ? 'quote'
        : null
      : panelMode === 'quote' && !canSendQuote
        ? null
        : panelMode === 'decline' && !canDecline
          ? null
          : panelMode;

  return (
    <article className={`${CARD_CLASS} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF1ED] pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#5B6E69]">#{inquiry.id}</span>
            <OperatorStatusBadge status={inquiry.status} offerAccepted={hasAcceptedOffer} />
          </div>
          <h3 className="mt-1.5 font-display text-lg font-bold text-[#1C2928]">
            {inquiry.facilityName}
          </h3>
          {stayLocationText(inquiry.facilityAddress) && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5B6E69]">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                location_on
              </span>
              <span>{stayLocationText(inquiry.facilityAddress)}</span>
            </p>
          )}
        </div>
        <div className="rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3.5 py-2 text-xs">
          <p className="font-semibold text-[#5B6E69]">Ngày ở dự kiến · Số khách</p>
          <p className="mt-0.5 font-bold text-[#1C2928]">
            {formatStayDate(inquiry.arrival)} – {formatStayDate(inquiry.departure)}
            {nights > 0 ? ` (${nights} đêm)` : ''} · {inquiry.guests} khách
          </p>
        </div>
      </div>

      {/* Guest Contact & Notes */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#EEF1ED] bg-[#FBF9F4] p-3.5 text-sm sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold text-[#5B6E69]">Khách hàng</p>
          <p className="mt-0.5 font-bold text-[#1C2928]">{inquiry.contactName}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-[#5B6E69]">Thông tin liên hệ</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <p className="break-all font-mono text-xs font-bold text-[#1C2928]">{inquiry.contact}</p>
            <button
              type="button"
              onClick={() => void copyContact()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DCE2DD] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#5B6E69] transition hover:border-[#174B4A] hover:text-[#174B4A]"
              aria-label={`Sao chép liên hệ của ${inquiry.contactName}`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                {copiedContact ? 'check' : 'content_copy'}
              </span>
              {copiedContact ? 'Đã chép' : 'Sao chép'}
            </button>
          </div>
        </div>
        {inquiry.note ? (
          <div className="border-t border-[#E6EBE7] pt-2.5 sm:col-span-2">
            <p className="text-[11px] font-semibold text-[#5B6E69]">Ghi chú của khách</p>
            <p className="mt-0.5 whitespace-pre-wrap text-sm text-[#1C2928]">{inquiry.note}</p>
          </div>
        ) : null}
      </div>

      {/* Sent text reply or decline reason */}
      {inquiry.status === 'Replied' && inquiry.reply ? (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#F4FAF7] px-4 py-3">
          <p className="text-xs font-bold text-[#065F46]">Phản hồi đã gửi tới khách</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[#1C2928]">{inquiry.reply}</p>
        </div>
      ) : inquiry.status === 'Declined' && inquiry.reply ? (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3">
          <p className="text-xs font-bold text-[#991B1B]">Đã từ chối yêu cầu</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-[#7F1D1D]">{inquiry.reply}</p>
        </div>
      ) : null}

      {/* Current offer card (always visible once sent) */}
      {inquiry.offer && (
        <OfferCard
          offer={inquiry.offer}
          facilityAddress={inquiry.facilityAddress}
          facilityLatitude={inquiry.facilityLatitude}
          facilityLongitude={inquiry.facilityLongitude}
          onChanged={(offer) => {
            const updated = { ...inquiry, offer };
            setInquiry(updated);
            onUpdated?.(updated);
          }}
        />
      )}

      {/* Unified response bar / panel */}
      {(canSendQuote || canDecline) && (
        <div className="space-y-3 border-t border-[#EEF1ED] pt-3.5">
          {activeMode === null ? (
            <div className="flex flex-wrap items-center gap-2.5">
              {canSendQuote && (
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  onClick={() => openPanel('quote')}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    request_quote
                  </span>
                  {hasOpenOffer ? 'Cập nhật báo giá' : 'Gửi báo giá'}
                </button>
              )}
              {canSendTextReply && (
                <button
                  type="button"
                  className={BTN_SECONDARY}
                  onClick={() => openPanel('reply')}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    chat
                  </span>
                  Nhắn tư vấn
                </button>
              )}
              {canDecline && (
                <button
                  type="button"
                  className={BTN_DANGER}
                  onClick={() => openPanel('decline')}
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    cancel
                  </span>
                  Từ chối
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Segmented mode switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Chọn cách xử lý yêu cầu"
                  className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1"
                >
                  {canSendQuote && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'quote'}
                      onClick={() => openPanel('quote')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        activeMode === 'quote'
                          ? 'bg-[#174B4A] text-white shadow-xs'
                          : 'text-[#5B6E69] hover:text-[#1C2928]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        request_quote
                      </span>
                      Báo giá phòng
                    </button>
                  )}
                  {canSendTextReply && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'reply'}
                      onClick={() => openPanel('reply')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        activeMode === 'reply'
                          ? 'bg-[#174B4A] text-white shadow-xs'
                          : 'text-[#5B6E69] hover:text-[#1C2928]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        chat
                      </span>
                      Nhắn tư vấn
                    </button>
                  )}
                  {canDecline && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'decline'}
                      onClick={() => openPanel('decline')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        activeMode === 'decline'
                          ? 'bg-[#991B1B] text-white shadow-xs'
                          : 'text-[#991B1B] hover:bg-[#FDECEF]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        cancel
                      </span>
                      Từ chối
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={closePanel}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#5B6E69] transition hover:bg-[#F1F5F3] hover:text-[#1C2928] disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    expand_less
                  </span>
                  Thu gọn
                </button>
              </div>

              {canSendQuote && quoteMounted && (
                <div className={activeMode === 'quote' ? '' : 'hidden'} hidden={activeMode !== 'quote'}>
                  <OfferComposer
                    inquiry={inquiry}
                    replacesOpenOffer={hasOpenOffer}
                    initialOffer={hasOpenOffer ? inquiry.offer : null}
                    onClose={closePanel}
                    onSent={(offer) => {
                      const updated: StayInquiry = { ...inquiry, status: 'Replied', offer };
                      setInquiry(updated);
                      closePanel();
                      onUpdated?.(updated);
                    }}
                  />
                </div>
              )}

              {activeMode === 'reply' && (
                <div className="space-y-3 rounded-xl border border-[#DCE2DD] bg-white p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`op-reply-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">
                        Nội dung tư vấn cho khách <span className="text-[#E02D4D]">*</span>
                      </label>
                      <span className="font-mono text-[11px] text-[#7C8E89]">{replyText.length}/1000</span>
                    </div>
                    <textarea
                      id={`op-reply-${inquiry.id}`}
                      className={`${TEXTAREA_CLASS} min-h-[88px]`}
                      maxLength={1000}
                      value={replyText}
                      disabled={busyAction !== null}
                      onChange={(event) => {
                        setReplyText(event.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Nhập thông tin tư vấn phòng trống, khung giờ nhận phòng hoặc cách liên hệ trực tiếp..."
                    />
                  </div>
                  <div className="flex items-start gap-2 rounded-xl border border-[#EECAB7] bg-[#FDF2EC] px-3 py-2 text-xs text-[#995436]">
                    <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                      forum
                    </span>
                    <span>{STAY_DIRECT_EXCHANGE_NOTICE}</span>
                  </div>
                  {error && (
                    <p role="alert" className="text-xs font-semibold text-[#991B1B]">
                      {error}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      className={BTN_PRIMARY}
                      disabled={busyAction !== null}
                      onClick={() => void submitDecision(false)}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        send
                      </span>
                      {busyAction === 'reply' ? 'Đang gửi phản hồi…' : 'Gửi phản hồi'}
                    </button>
                    <button
                      type="button"
                      className={BTN_SECONDARY}
                      disabled={busyAction !== null}
                      onClick={() => {
                        setError('');
                        setPanelMode(null);
                      }}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}

              {activeMode === 'decline' && (
                <div className="space-y-3 rounded-xl border border-[#FECDD3] bg-[#FFF8F9] p-4">
                  {hasOpenOffer && (
                    <p className="rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]">
                      Báo giá đang hiệu lực sẽ tự động được rút khi bạn từ chối yêu cầu này.
                    </p>
                  )}
                  <div>
                    <p className="text-[11px] font-bold text-[#5B6E69]">Chọn nhanh lý do:</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {QUICK_DECLINE_REASONS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => {
                            setDeclineReason(reason);
                            if (error) setError('');
                          }}
                          className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                            declineReason === reason
                              ? 'border-[#991B1B] bg-[#FDECEF] text-[#991B1B]'
                              : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#991B1B] hover:text-[#991B1B]'
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`op-decline-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">
                        Lý do từ chối <span className="text-[#E02D4D]">*</span>
                      </label>
                      <span className="font-mono text-[11px] text-[#7C8E89]">{declineReason.length}/1000</span>
                    </div>
                    <textarea
                      id={`op-decline-${inquiry.id}`}
                      className={`${TEXTAREA_CLASS} min-h-[84px]`}
                      maxLength={1000}
                      value={declineReason}
                      disabled={busyAction !== null}
                      onChange={(event) => {
                        setDeclineReason(event.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Nhập lý do để khách biết và chủ động chọn phương án khác..."
                    />
                  </div>
                  {error && (
                    <p role="alert" className="text-xs font-semibold text-[#991B1B]">
                      {error}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      className={BTN_DANGER}
                      disabled={busyAction !== null}
                      onClick={() => void submitDecision(true)}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        cancel
                      </span>
                      {busyAction === 'decline' ? 'Đang từ chối…' : 'Từ chối yêu cầu'}
                    </button>
                    <button
                      type="button"
                      className={BTN_SECONDARY}
                      disabled={busyAction !== null}
                      onClick={() => {
                        setError('');
                        setPanelMode(null);
                      }}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function ProviderStays({ requestId }: { requestId?: number }) {
  return <ProviderStaysContent key={requestId ?? 'list'} requestId={requestId} />;
}

function ProviderStaysContent({ requestId }: { requestId?: number }) {
  const [activeTab, setActiveTab] = useState<'inquiries' | 'listings'>('inquiries');
  const [statusFilter, setStatusFilter] = useState<'all' | StayInquiry['status']>('all');
  const inquiryPath = '/api/provider/stays/inquiries' + (
    requestId ? `/${requestId}` : statusFilter === 'all' ? '' : `?status=${statusFilter}`
  );
  const listings = useStayPages<StayFacility>(requestId ? undefined : '/api/provider/stays/listings');
  const inquiries = useStayPages<StayInquiry>(inquiryPath, requestId !== undefined);
  const error = (activeTab === 'inquiries' ? inquiries : listings).error;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-[#EECAB7] bg-[#FDF2EC] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#995436]">
              Đối tác lưu trú
            </span>
            <span className="text-xs font-semibold text-[#5B6E69]">
              Quản lý cơ sở lưu trú &amp; phản hồi khách hàng
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#1C2928]">
            {requestId ? `Chi tiết yêu cầu lưu trú #${requestId}` : 'Quản lý lưu trú'}
          </h1>
        </div>
        {requestId && (
          <Link href="/provider/stays" className={BTN_SECONDARY}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            Quay lại danh sách yêu cầu
          </Link>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-sm font-semibold text-[#991B1B]"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            error
          </span>
          <span>{error}</span>
        </div>
      )}

      {/* Workspace Tabs (Inquiries vs Verified Stay Listings) */}
      {!requestId && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE2DD] pb-3" role="tablist" aria-label="Mục quản lý lưu trú">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inquiries'}
            onClick={() => setActiveTab('inquiries')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === 'inquiries'
                ? 'bg-[#174B4A] text-white'
                : 'border border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#174B4A]'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              inbox
            </span>
            Yêu cầu lưu trú
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'listings'}
            onClick={() => setActiveTab('listings')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === 'listings'
                ? 'bg-[#174B4A] text-white'
                : 'border border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#174B4A]'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              hotel
            </span>
            Hồ sơ cơ sở lưu trú
          </button>
        </div>
      )}

      {/* TAB 1: INQUIRIES */}
      {(requestId || activeTab === 'inquiries') && (
        <section className="space-y-4">
          {!requestId && (
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', 'Tất cả'],
                  ['Sent', `${stayStatus.Sent} (chờ phản hồi)`],
                  ['Replied', stayStatus.Replied],
                  ['Declined', stayStatus.Declined],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    statusFilter === key
                      ? 'border-[#174B4A] bg-[#174B4A] text-white'
                      : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#174B4A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {!inquiries.items && !error && (
            <div role="status" className="py-8 text-center text-sm font-semibold text-[#5B6E69]">
              Đang tải danh sách yêu cầu lưu trú…
            </div>
          )}

          {inquiries.items?.length === 0 && !inquiries.hasMore && (
            <div className={`${CARD_CLASS} py-10 text-center`}>
              <p className="text-base font-bold text-[#1C2928]">Chưa có yêu cầu lưu trú phù hợp.</p>
              <p className="mt-1 text-xs text-[#5B6E69]">
                Yêu cầu mới từ du khách sẽ xuất hiện tại đây và qua chuông thông báo.
              </p>
            </div>
          )}

          <div className="space-y-4">
            {inquiries.items?.map((inquiry) => (
              <InquiryReply
                key={inquiry.id}
                initial={inquiry}
                defaultExpanded={requestId !== undefined || (inquiries.items?.length === 1 && inquiry.status === 'Sent')}
                onUpdated={(updated) => {
                  if (statusFilter === 'all' || statusFilter === updated.status) {
                    inquiries.replace(updated);
                  } else {
                    inquiries.remove(updated.id);
                  }
                }}
              />
            ))}
          </div>

          {inquiries.hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                className={BTN_SECONDARY}
                disabled={inquiries.loadingMore}
                onClick={inquiries.loadMore}
              >
                {inquiries.loadingMore ? 'Đang tải…' : 'Xem thêm yêu cầu'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: VERIFIED STAY LISTINGS */}
      {!requestId && activeTab === 'listings' && (
        <section className="space-y-4">
          {!listings.items && !error && (
            <div role="status" className="py-8 text-center text-sm font-semibold text-[#5B6E69]">
              Đang tải hồ sơ cơ sở lưu trú…
            </div>
          )}
          {listings.items?.length === 0 && (
            <div className={`${CARD_CLASS} py-10 text-center`}>
              <p className="text-base font-bold text-[#1C2928]">
                Tài khoản chưa được nhân viên TripMate giao quản lý cơ sở lưu trú nào.
              </p>
              <p className="mt-1 text-xs text-[#5B6E69]">
                Sau khi nhân viên xác minh quyền đại diện, cơ sở của bạn sẽ xuất hiện tại đây để bật/tắt nhận yêu cầu.
              </p>
            </div>
          )}
          {listings.items?.map((facility) => (
            <ListingEditor
              key={facility.poiId}
              facility={facility}
              onUpdated={(updated) => listings.replace(updated)}
            />
          ))}
          {listings.hasMore && (
            <div className="flex justify-center pt-2">
              <button type="button" className={BTN_SECONDARY} disabled={listings.loadingMore} onClick={listings.loadMore}>
                {listings.loadingMore ? 'Đang tải…' : 'Xem thêm cơ sở'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

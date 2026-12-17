'use client';

import { useEffect, useState } from 'react';

import {
  fetchBookingParticipants,
  updateBookingParticipant,
  type BookingParticipantView,
  type BookingParticipantsView,
} from '../services/participantsApi';

const TYPE_LABELS: Record<string, string> = { Adult: 'Người lớn', Child: 'Trẻ em', Infant: 'Em bé' };
const DOCUMENT_LABELS: Record<string, string> = { CCCD: 'CCCD', Passport: 'Hộ chiếu', Other: 'Khác' };

const copy = {
  heading: 'Danh sách hành khách',
  loading: 'Đang tải danh sách hành khách…',
  unavailable: 'Chưa tải được danh sách hành khách.',
  edit: 'Sửa',
  save: 'Lưu thay đổi',
  cancel: 'Hủy',
  saving: 'Đang lưu…',
  saved: 'Đã cập nhật thông tin hành khách. Nhà điều hành đã được thông báo.',
  cancelled: 'Đã hủy khỏi đơn',
  deadline: (value: string) => `Có thể sửa đến ${value} (24 giờ trước giờ khởi hành).`,
  fullName: 'Họ tên (như trên giấy tờ)',
  phone: 'Số điện thoại',
  email: 'Email',
  documentType: 'Loại giấy tờ',
  documentNumber: 'Số giấy tờ mới (để trống nếu không đổi)',
  nationality: 'Quốc tịch (mã 3 ký tự, ví dụ VNM)',
  none: 'Không có',
  failed: 'Không thể lưu lúc này. Vui lòng thử lại.',
} as const;

function formatLocal(utc: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(utc));
}

interface Draft {
  fullName: string;
  phoneNumber: string;
  email: string;
  idDocumentType: '' | 'CCCD' | 'Passport' | 'Other';
  idDocumentNumber: string;
  nationality: string;
}

function toDraft(participant: BookingParticipantView): Draft {
  return {
    fullName: participant.fullName,
    phoneNumber: participant.phoneNumber ?? '',
    email: participant.email ?? '',
    idDocumentType: participant.idDocumentType ?? '',
    idDocumentNumber: '',
    nationality: participant.nationality ?? '',
  };
}

/** Lets the Traveler review and correct passenger details before departure. */
export function BookingParticipantsEditor({ bookingId, disabled = false }: { bookingId: string; disabled?: boolean }) {
  const [view, setView] = useState<BookingParticipantsView | null>(null);
  const [failed, setFailed] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (disabled) return;
    const controller = new AbortController();
    fetchBookingParticipants(bookingId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) setView(result.data);
      else setFailed(true);
    });
    return () => controller.abort();
  }, [bookingId, disabled]);

  if (disabled) return null;
  if (failed) return <p className="text-xs text-[#5B6E69]">{copy.unavailable}</p>;
  if (!view) return <p role="status" className="text-xs text-[#5B6E69]">{copy.loading}</p>;

  function startEdit(participant: BookingParticipantView) {
    setEditingId(participant.participantId);
    setDraft(toDraft(participant));
    setMessage(null);
  }

  async function save(participantId: number) {
    if (!draft) return;
    setSaving(true);
    setMessage(null);
    const result = await updateBookingParticipant(bookingId, participantId, {
      fullName: draft.fullName.trim(),
      phoneNumber: draft.phoneNumber.trim() || null,
      email: draft.email.trim() || null,
      idDocumentType: draft.idDocumentType || null,
      ...(draft.idDocumentNumber.trim() ? { idDocumentNumber: draft.idDocumentNumber.trim() } : {}),
      nationality: draft.nationality.trim().toUpperCase() || null,
    });
    setSaving(false);
    if (!result.ok) {
      setMessage({ tone: 'error', text: result.message ?? copy.failed });
      return;
    }
    setView((current) =>
      current
        ? {
            ...current,
            participants: current.participants.map((participant) =>
              participant.participantId === participantId
                ? {
                    ...participant,
                    fullName: result.data.fullName,
                    phoneNumber: result.data.phoneNumber,
                    email: result.data.email,
                    idDocumentType: result.data.idDocumentType,
                    nationality: result.data.nationality,
                    idDocumentNumberMasked: draft.idDocumentNumber.trim()
                      ? `••••${draft.idDocumentNumber.trim().slice(-4)}`
                      : participant.idDocumentNumberMasked,
                  }
                : participant,
            ),
          }
        : current,
    );
    setEditingId(null);
    setDraft(null);
    setMessage({ tone: 'ok', text: copy.saved });
  }

  const field = 'mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm';

  return (
    <div className="space-y-2 py-1" data-testid="booking-participants-editor">
      {view.canEdit ? (
        <p className="text-xs text-[#5B6E69]">{copy.deadline(formatLocal(view.editDeadlineUtc))}</p>
      ) : view.editBlockedReason ? (
        <p className="text-xs text-[#5B6E69]">{view.editBlockedReason}</p>
      ) : null}
      <ul className="divide-y divide-slate-100">
        {view.participants.map((participant) => (
          <li key={participant.participantId} className="py-2">
            {editingId === participant.participantId && draft ? (
              <form
                className="space-y-2 text-xs text-slate-600"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save(participant.participantId);
                }}
              >
                <label className="block">
                  {copy.fullName}
                  <input required maxLength={150} className={field} value={draft.fullName}
                    onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    {copy.phone}
                    <input maxLength={20} inputMode="tel" className={field} value={draft.phoneNumber}
                      onChange={(event) => setDraft({ ...draft, phoneNumber: event.target.value })} />
                  </label>
                  <label className="block">
                    {copy.email}
                    <input type="email" maxLength={256} className={field} value={draft.email}
                      onChange={(event) => setDraft({ ...draft, email: event.target.value })} />
                  </label>
                  <label className="block">
                    {copy.documentType}
                    <select className={field} value={draft.idDocumentType}
                      onChange={(event) => setDraft({ ...draft, idDocumentType: event.target.value as Draft['idDocumentType'] })}>
                      <option value="">{copy.none}</option>
                      <option value="CCCD">CCCD</option>
                      <option value="Passport">Hộ chiếu</option>
                      <option value="Other">Khác</option>
                    </select>
                  </label>
                  <label className="block">
                    {copy.nationality}
                    <input maxLength={3} className={field} value={draft.nationality}
                      onChange={(event) => setDraft({ ...draft, nationality: event.target.value })} />
                  </label>
                </div>
                <label className="block">
                  {copy.documentNumber}
                  <input maxLength={50} autoComplete="off" className={field} value={draft.idDocumentNumber}
                    placeholder={participant.idDocumentNumberMasked ?? ''}
                    onChange={(event) => setDraft({ ...draft, idDocumentNumber: event.target.value })} />
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold"
                    onClick={() => { setEditingId(null); setDraft(null); }}>
                    {copy.cancel}
                  </button>
                  <button type="submit" disabled={saving}
                    className="rounded-lg bg-[#103B39] px-3 py-1.5 font-semibold text-white disabled:opacity-50">
                    {saving ? copy.saving : copy.save}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className={participant.isCancelled ? 'text-slate-400 line-through' : ''}>
                  <p className="font-semibold text-[#1C2928]">{participant.fullName}</p>
                  <p className="text-xs text-[#5B6E69]">
                    {TYPE_LABELS[participant.participantType] ?? participant.participantType}
                    {participant.idDocumentType
                      ? ` · ${DOCUMENT_LABELS[participant.idDocumentType] ?? participant.idDocumentType} ${participant.idDocumentNumberMasked ?? ''}`
                      : ''}
                    {participant.phoneNumber ? ` · ${participant.phoneNumber}` : ''}
                  </p>
                </div>
                {participant.isCancelled ? (
                  <span className="text-xs text-slate-500">{copy.cancelled}</span>
                ) : view.canEdit ? (
                  <button type="button" onClick={() => startEdit(participant)}
                    className="rounded-lg border border-[#103B39]/25 px-2.5 py-1 text-xs font-bold text-[#103B39]">
                    {copy.edit}
                  </button>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
      {message ? (
        <p role={message.tone === 'error' ? 'alert' : 'status'}
          className={`text-xs ${message.tone === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

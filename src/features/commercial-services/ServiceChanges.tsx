'use client';

import { ReturnTerms, type Terms } from './ReturnTerms';
import { useEffect, useRef, useState } from 'react';
import { VndAmountInput } from '@/components/ui/VndAmountInput';
import { validateVndAmount } from '@/lib/vndInput';
import { commercialServiceRequest, formatVnd, formatVietnamDateTime, PRICE_UNIT_LABELS } from './commercialServiceApi';
import { workflowRequest } from '@/features/hotel-service-provider/services/workflowClient';
import { opsError } from './ServiceOps';

const MAX_CHANGE_AMOUNT = 9_999_999_999;

type Change = { id: number; by: 'traveler' | 'provider'; at: string; expiresAt: string; status: string; start: string; end: string | null;
  quantity: number; serviceId: number; serviceName: string; amount: number; oldStart: string; oldEnd: string | null; oldQuantity: number;
  guests?: number | null; oldGuests?: number | null; terms?: Terms;
  oldServiceId: number; oldAmount: number; note: string; decidedAt?: string | null; reason?: string | null; refund: number; due: number; extension?: boolean };
type ChangeOption = { id: number; name: string; priceAmount: number; priceUnit: string; terms?: Terms };
type View = { id: number; version: string; category: string; startsAt: string; endsAt: string | null; quantity: number; serviceId: number;
  serviceName: string; totalPrice: number; netPrepaid: number; mode: 'any' | 'extend' | null; guests?: number | null;
  changes: { change: Change; actions: string[] }[]; options: ChangeOption[] };
type Role = 'traveler' | 'provider';

const STATUS: Record<string, string> = { Pending: 'Chờ trả lời', Accepted: 'Đã áp dụng', Rejected: 'Bị từ chối', Expired: 'Đã hết hạn', Withdrawn: 'Đã rút lại' };
const ACTION: Record<string, string> = { accept: 'Đồng ý thay đổi', reject: 'Từ chối', withdraw: 'Rút đề xuất' };
const WHO: Record<string, string> = { traveler: 'Khách', provider: 'Đối tác' };

const INPUT_CLASS =
  'mt-1 block min-h-11 w-full rounded-xl border border-[#BFC9C3] bg-white px-3 py-2 text-sm text-[#1C2928] transition focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15 disabled:cursor-not-allowed disabled:bg-[#EFF2F0] disabled:text-[#5B6E69]';
const VND_INPUT_CLASS =
  'block min-h-11 w-full rounded-xl border border-[#BFC9C3] bg-white px-3 py-2 text-sm text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15';
const BTN_PRIMARY =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 disabled:cursor-not-allowed disabled:opacity-40';
const BTN_SECONDARY =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#F7F5EF] hover:text-[#174B4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30 disabled:cursor-not-allowed disabled:opacity-40';
const BTN_DANGER_OUTLINE =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-2 text-xs font-bold text-[#991B1B] transition hover:bg-[#FDECEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02D4D]/30 disabled:cursor-not-allowed disabled:opacity-40';

/** ISO instant → value for a Vietnam-time datetime-local input (YYYY-MM-DDTHH:mm). */
export function toVietnamLocal(iso: string): string {
  return new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(0, 16);
}
/** Vietnam-time datetime-local (or date) value → ISO instant. */
export function fromVietnamLocal(local: string, time = '00:00'): string {
  return new Date(`${local.length === 10 ? `${local}T${time}` : local.slice(0, 16)}:00+07:00`).toISOString();
}

function request<T>(role: Role, id: number, path = '', init?: RequestInit): Promise<T> {
  return role === 'traveler'
    ? commercialServiceRequest<T>(`/traveler/service-ops/${id}/changes${path}`, init)
    : workflowRequest(`/api/provider/service-ops/${id}/changes${path}`, init) as Promise<T>;
}

function ChangeStatusBadge({ status }: { status: string }) {
  const label = STATUS[status] ?? status;
  if (status === 'Accepted') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">check_circle</span>
        {label}
      </span>
    );
  }
  if (status === 'Pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3E2] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">schedule</span>
        {label}
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FDECEF] px-2.5 py-0.5 text-[11px] font-bold text-[#991B1B]">
        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">cancel</span>
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#CFD8D4] bg-[#EFF2F0] px-2.5 py-0.5 text-[11px] font-bold text-[#475955]">
      {label}
    </span>
  );
}

function Summary({ change, options }: { change: Change; options: readonly ChangeOption[] }) {
  const diff = change.amount - change.oldAmount;
  const startChanged = change.start !== change.oldStart;
  const endChanged = change.end !== change.oldEnd;
  const qtyChanged = change.quantity !== change.oldQuantity;
  const guestsChanged = change.guests != null && change.guests !== change.oldGuests;
  const serviceChanged = change.serviceId !== change.oldServiceId;
  const priceChanged = diff !== 0;
  const oldServiceName = serviceChanged ? options.find(option => option.id === change.oldServiceId)?.name : undefined;

  const rowDt = (changed: boolean) =>
    changed ? 'py-1 font-semibold text-[#174B4A]' : 'py-1 text-[#5B6E69]';
  const rowDd = (changed: boolean) =>
    changed
      ? 'col-span-2 rounded-md bg-[#F0F7F4] px-2 py-1 text-[#1C2928]'
      : 'col-span-2 px-2 py-1 text-[#5B6E69]';

  return (
    <dl className="grid grid-cols-[auto_1fr_1fr] items-baseline gap-x-3 gap-y-1 rounded-xl border border-[#E6EBE7] bg-[#FAFBF9] p-3 text-xs">
      <dt className="border-b border-[#E6EBE7] pb-1.5 font-bold text-[#1C2928]">Mục</dt>
      <dd className="col-span-2 border-b border-[#E6EBE7] px-2 pb-1.5 font-bold text-[#1C2928]">Hiện tại → Đề xuất</dd>

      <dt className={rowDt(startChanged)}>Bắt đầu</dt>
      <dd className={rowDd(startChanged)}>
        {formatVietnamDateTime(change.oldStart)} → <strong className={startChanged ? 'text-[#174B4A]' : ''}>{formatVietnamDateTime(change.start)}</strong>
      </dd>

      {(change.end || change.oldEnd) && (
        <>
          <dt className={rowDt(endChanged)}>Kết thúc</dt>
          <dd className={rowDd(endChanged)}>
            {change.oldEnd ? formatVietnamDateTime(change.oldEnd) : '—'} → <strong className={endChanged ? 'text-[#174B4A]' : ''}>{change.end ? formatVietnamDateTime(change.end) : '—'}</strong>
          </dd>
        </>
      )}

      <dt className={rowDt(qtyChanged)}>{change.guests != null ? 'Số phòng' : 'Số lượng'}</dt>
      <dd className={rowDd(qtyChanged)}>
        {change.oldQuantity} → <strong className={qtyChanged ? 'text-[#174B4A]' : ''}>{change.quantity}</strong>
      </dd>

      {change.guests != null && (
        <>
          <dt className={rowDt(guestsChanged)}>Số khách</dt>
          <dd className={rowDd(guestsChanged)}>
            {change.oldGuests ?? 'Chưa ghi nhận'} → <strong className={guestsChanged ? 'text-[#174B4A]' : ''}>{change.guests}</strong>
          </dd>
        </>
      )}

      {serviceChanged && (
        <>
          <dt className={rowDt(true)}>Dịch vụ</dt>
          <dd className={rowDd(true)}>
            {oldServiceName ? `${oldServiceName} → ` : '→ '}<strong className="text-[#174B4A]">{change.serviceName}</strong>
          </dd>
        </>
      )}

      <dt className={rowDt(priceChanged)}>Giá</dt>
      <dd className={rowDd(priceChanged)}>
        {formatVnd(change.oldAmount)} → <strong className={priceChanged ? 'text-[#174B4A]' : ''}>{formatVnd(change.amount)}</strong>{' '}
        <span className={diff > 0 ? 'font-bold text-[#995436]' : diff < 0 ? 'font-bold text-[#065F46]' : ''}>
          ({diff >= 0 ? '+' : '−'}{formatVnd(Math.abs(diff))})
        </span>
      </dd>
    </dl>
  );
}

/**
 * Change requests of a confirmed booking: the current terms, the history of proposals and, when allowed, a form to
 * propose a new time, end, count or service. Every answer goes through a confirmation panel that shows the old and new
 * terms, the price difference and the deadline.
 */
export type ServiceChangesSummary = {
  hasContent: boolean;
  pendingForMe: number;
  totalCount: number;
};

export function ServiceChanges({
  role,
  id,
  onChanged,
  onReload,
  onSummaryChange,
  refreshSignal = 0,
}: {
  role: Role;
  id: number;
  onChanged?: () => void;
  onReload?: () => void;
  onSummaryChange?: (summary: ServiceChangesSummary) => void;
  refreshSignal?: number | string;
}) {
  const [view, setView] = useState<View | null>(null);
  const [revision, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasUpdateHint, setHasUpdateHint] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ change: Change; decision: string } | null>(null);
  const [form, setForm] = useState({ start: '', end: '', quantity: 1, guests: '', serviceId: 0, amount: '', note: '' });
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const viewRef = useRef<View | null>(null);
  const onSummaryRef = useRef(onSummaryChange);
  const editingRef = useRef(false);
  const lastAppliedRevision = useRef(0);

  useEffect(() => {
    onSummaryRef.current = onSummaryChange;
  }, [onSummaryChange]);

  useEffect(() => {
    viewRef.current = view;
    if (view && onSummaryRef.current) {
      onSummaryRef.current({
        hasContent: Boolean(view.mode) || view.changes.length > 0,
        pendingForMe: view.changes.filter((entry) => entry.change.status === 'Pending' && entry.change.by !== role).length,
        totalCount: view.changes.length,
      });
    }
  }, [view, role]);

  useEffect(() => {
    editingRef.current = open || Boolean(confirm);
  }, [open, confirm]);

  useEffect(() => {
    let alive = true;
    const isManualReload = revision !== lastAppliedRevision.current;
    lastAppliedRevision.current = revision;
    request<View>(role, id)
      .then((data) => {
        if (!alive) return;
        const previous = viewRef.current;
        if (!isManualReload && editingRef.current && previous && data.version !== previous.version) {
          setHasUpdateHint(true);
          setRefreshing(false);
          return;
        }
        if (previous && data.version !== previous.version) {
          setNotice('');
        }
        setView(data);
        setHasUpdateHint(false);
        fail(false);
        setRefreshing(false);
      })
      .catch(() => {
        if (!alive) return;
        setRefreshing(false);
        if (!viewRef.current) fail(true);
      });
    return () => { alive = false; };
  }, [role, id, revision, refreshSignal]);

  if (failed) {
    return (
      <div className="my-4 rounded-xl border border-[#FECDD3] bg-[#FDECEF] p-3 text-xs text-[#991B1B]">
        <button type="button" className="font-bold underline" onClick={() => refresh(v => v + 1)}>
          Tải lại yêu cầu thay đổi
        </button>
      </div>
    );
  }
  if (!view || (!view.mode && view.changes.length === 0)) return null;

  const hotel = view.category === 'Hotel';
  const extend = view.mode === 'extend';
  const selected = view.options.find(option => option.id === form.serviceId);
  const replacing = form.serviceId !== view.serviceId;
  const quote = replacing ? selected : undefined;
  const guestCount = Number(form.guests);
  const invalidGuests = hotel && !extend && (form.guests !== '' || view.guests != null)
    && (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 50);
  const amountValidation = role === 'provider'
    ? validateVndAmount(form.amount, {
        label: 'Giá mới do đối tác báo',
        required: false,
        min: 0,
        max: MAX_CHANGE_AMOUNT,
      })
    : { value: null, error: null };
  const invalidAmount = Boolean(amountValidation.error);

  const handleManualReload = () => {
    setRefreshing(true);
    setHasUpdateHint(false);
    setError('');
    refresh(v => v + 1);
    onReload?.();
  };

  const applyLatestExternalUpdate = () => {
    setOpen(false);
    setConfirm(null);
    setHasUpdateHint(false);
    setRefreshing(true);
    refresh(v => v + 1);
    onReload?.();
  };

  const startForm = () => {
    setForm({ start: hotel ? toVietnamLocal(view.startsAt).slice(0, 10) : toVietnamLocal(view.startsAt),
      end: view.endsAt ? (hotel ? toVietnamLocal(view.endsAt).slice(0, 10) : toVietnamLocal(view.endsAt)) : '',
      quantity: view.quantity, guests: view.guests?.toString() ?? '', serviceId: view.serviceId, amount: '', note: '' });
    setError(''); setNotice(''); setHasUpdateHint(false); setOpen(true);
  };

  const run = async (action: () => Promise<View>, done: string) => {
    setBusy(true); setError('');
    try {
      const next = await action();
      setView(next); setOpen(false); setConfirm(null); setReason(''); setHasUpdateHint(false); setNotice(done); onChanged?.();
    } catch (err) {
      if (open && replacing) {
        // Do not silently replace a selected price with a refreshed one.
        setOpen(false);
        setView(null);
        setError(opsError(err, 'Chưa xác nhận được đề xuất.') + ' Kiểm tra lại đơn giá và điều kiện trước khi gửi lại.');
      } else {
        setError(opsError(err, 'Chưa gửi được. Tải lại để xem trạng thái mới nhất.'));
      }
      refresh(v => v + 1);
    } finally { setBusy(false); }
  };

  const propose = () => run(() => request<View>(role, id, '', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: view.version,
      startsAt: fromVietnamLocal(form.start, hotel ? '14:00' : '00:00'),
      endsAt: form.end ? fromVietnamLocal(form.end, hotel ? '12:00' : '00:00') : null,
      quantity: form.quantity, serviceId: form.serviceId || null,
      expectedTerms: selected?.terms?.code,
      expectedPriceAmount: quote?.priceAmount, expectedPriceUnit: quote?.priceUnit,
      guests: hotel && !extend && form.guests !== '' ? guestCount : undefined,
      amount: role === 'provider' ? amountValidation.value : null, note: form.note }) }),
  'Đã gửi đề xuất. Bên còn lại có tối đa 24 giờ để trả lời; đơn hiện tại được giữ nguyên trong thời gian này.');

  const decide = () => confirm && run(() => request<View>(role, id, `/${confirm.change.id}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: view.version, decision: confirm.decision, reason: reason || null }) }),
  confirm.decision === 'accept' ? 'Đã áp dụng thay đổi. Phiếu xác nhận và lịch trình dùng thông tin mới.' : 'Đã ghi nhận.');

  return (
    <section
      aria-label={`Thay đổi đơn SR-${view.id}`}
      data-changes={view.id}
      className="my-4 space-y-3 rounded-2xl border border-[#DCE2DD] bg-[#F7F5EF] p-4 text-sm text-[#1C2928] shadow-2xs sm:p-5 [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E3E8E4] pb-3">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1C2928]">
            <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
              published_with_changes
            </span>
            <span>Thay đổi đơn · SR-{view.id}</span>
          </h3>
          <p className="text-xs text-[#5B6E69]">
            Hiện tại: {formatVietnamDateTime(view.startsAt)}{view.endsAt ? ` → ${formatVietnamDateTime(view.endsAt)}` : ''} · {view.quantity}{hotel && ` phòng · ${view.guests == null ? 'Chưa ghi nhận số khách' : view.guests + ' khách'}`} · <strong className="text-[#1C2928]">{view.serviceName}</strong> · <strong className="text-[#174B4A]">{formatVnd(view.totalPrice)}</strong>
          </p>
        </div>
        <button
          type="button"
          disabled={busy || refreshing}
          onClick={handleManualReload}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#DCE2DD] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] disabled:opacity-50"
        >
          <span className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true">
            refresh
          </span>
          <span>{refreshing ? 'Đang tải...' : 'Tải lại'}</span>
        </button>
      </div>

      {hasUpdateHint && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3.5 py-2.5 text-xs font-semibold text-[#92400E]">
          <span>Đơn vừa có cập nhật mới từ bên còn lại. Hãy tải lại để xem trạng thái mới nhất trước khi tiếp tục.</span>
          <button
            type="button"
            onClick={applyLatestExternalUpdate}
            className="rounded-lg bg-[#92400E] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#78350F]"
          >
            Xem trạng thái mới
          </button>
        </div>
      )}

      {notice && (
        <p role="status" className="rounded-xl border border-[#A7F3D0] bg-[#E6F7F0] px-3.5 py-2.5 text-xs font-semibold text-[#065F46]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
          {error}
        </p>
      )}

      {view.changes.slice().reverse().map(({ change, actions }) => (
        <article
          key={change.id}
          data-change={change.id}
          className="space-y-3 rounded-xl border border-[#DCE2DD] bg-white p-3.5 shadow-2xs sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#1C2928]">
              #{change.id} · {WHO[change.by]} đề xuất
              {change.status === 'Pending' && (
                <span className="font-medium text-[#92400E]"> · trả lời trước {formatVietnamDateTime(change.expiresAt)}</span>
              )}
              {change.status !== 'Pending' && change.decidedAt && (
                <span className="font-normal text-[#5B6E69]"> · {formatVietnamDateTime(change.decidedAt)}</span>
              )}
            </p>
            <ChangeStatusBadge status={change.status} />
          </div>

          {change.status === 'Pending' && (
            <p className="rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs text-[#92400E]">
              {change.by === role
                ? `Đang chờ ${role === 'traveler' ? 'đối tác' : 'du khách'} phản hồi trước ${formatVietnamDateTime(change.expiresAt)}. Đơn hiện tại vẫn giữ nguyên trong lúc chờ.`
                : `${WHO[change.by]} vừa đề xuất thay đổi. Hãy kiểm tra các mục thay đổi bên dưới rồi chọn Đồng ý thay đổi hoặc Từ chối trước ${formatVietnamDateTime(change.expiresAt)}.`}
            </p>
          )}

          <Summary change={change} options={view.options} />

          {change.status === 'Pending' && (
            <ReturnTerms terms={change.terms} quantity={change.quantity} vehicle={view.category === 'Vehicle'} />
          )}

          {change.note && (
            <p className="text-xs text-[#3B4E4A]">
              <strong className="text-[#1C2928]">Ghi chú:</strong> {change.note}
            </p>
          )}
          {change.reason && (
            <p className="text-xs text-[#3B4E4A]">
              <strong className="text-[#1C2928]">Phản hồi:</strong> {change.reason}
            </p>
          )}

          {change.status === 'Accepted' && (
            <div className="space-y-1 rounded-xl border border-[#A7F3D0] bg-[#E6F7F0] px-3 py-2.5 text-xs text-[#065F46]">
              <p className="font-semibold">
                Thay đổi đã được áp dụng vào đơn và phiếu xác nhận. Không cần thao tác thêm cho đề xuất này.
              </p>
              {(change.refund > 0 || change.due > 0) && (
                <p>
                  {change.refund > 0
                    ? `Đối tác hoàn ${formatVnd(change.refund)} qua quy trình hoàn tiền.`
                    : change.extension
                    ? `Phí gia hạn tại chỗ: ${formatVnd(change.due)}.`
                    : `Còn phải trả tại chỗ khi áp dụng: ${formatVnd(change.due)}.`}
                </p>
              )}
            </div>
          )}

          {(change.status === 'Rejected' || change.status === 'Expired' || change.status === 'Withdrawn') && (
            <p className="text-xs text-[#5B6E69]">Đơn hiện tại vẫn được giữ nguyên theo thông tin trước đó.</p>
          )}

          {actions.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {actions.map(action => (
                <button
                  key={action}
                  type="button"
                  data-decision={action}
                  disabled={busy}
                  className={action === 'accept' ? BTN_PRIMARY : BTN_DANGER_OUTLINE}
                  onClick={() => { setConfirm({ change, decision: action }); setReason(''); }}
                >
                  {ACTION[action]}
                </button>
              ))}
            </div>
          )}
        </article>
      ))}

      {confirm && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Xác nhận trả lời đề xuất"
          className="space-y-3 rounded-xl border-2 border-[#174B4A]/30 bg-white p-4 shadow-sm"
        >
          <strong className="block text-sm font-extrabold text-[#1C2928]">
            {ACTION[confirm.decision]} #{confirm.change.id}?
          </strong>
          <Summary change={confirm.change} options={view.options} />
          <ReturnTerms terms={confirm.change.terms} quantity={confirm.change.quantity} vehicle={view.category === 'Vehicle'} />
          {confirm.decision === 'accept' && (
            <p className="rounded-xl border border-[#E6EBE7] bg-[#F7F5EF] px-3 py-2 text-xs text-[#3B4E4A]">
              Hệ thống kiểm tra lại chỗ trống ngay khi bạn đồng ý. Nếu hết chỗ, đơn hiện tại được giữ nguyên.
              {confirm.change.amount < confirm.change.oldAmount && view.netPrepaid > confirm.change.amount
                ? ' Khoản trả trước vượt giá mới sẽ được hoàn theo chính sách hủy đã áp dụng cho đơn.'
                : ''}
              {confirm.change.amount > confirm.change.oldAmount
                ? ` Phần chênh ${formatVnd(confirm.change.amount - confirm.change.oldAmount)} thanh toán tại chỗ, không thu trực tuyến.`
                : ''}
            </p>
          )}
          {confirm.decision !== 'accept' && (
            <label className="block text-xs font-bold text-[#1C2928]">
              Lý do (không bắt buộc)
              <textarea
                className={`${INPUT_CLASS} min-h-20 font-normal`}
                maxLength={600}
                value={reason}
                onChange={e => setReason(e.target.value)}
              />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" data-confirm disabled={busy} className={BTN_PRIMARY} onClick={decide}>
              {busy ? 'Đang xử lý...' : 'Xác nhận'}
            </button>
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => setConfirm(null)}>
              Đóng
            </button>
          </div>
        </div>
      )}

      {view.mode && !open && !confirm && (
        <button type="button" data-propose className={BTN_PRIMARY} onClick={startForm}>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">edit_calendar</span>
          <span>{extend ? 'Đề xuất gia hạn' : 'Đề xuất thay đổi'}</span>
        </button>
      )}

      {open && (
        <div className="space-y-3 rounded-xl border border-[#DCE2DD] bg-white p-4 shadow-2xs">
          <div>
            <strong className="block text-sm font-extrabold text-[#1C2928]">
              {extend ? 'Gia hạn thời gian kết thúc' : 'Đề xuất thay đổi'}
            </strong>
            <p className="mt-1 text-xs text-[#5B6E69]">
              Đơn hiện tại được giữ nguyên cho đến khi bên còn lại đồng ý. Giá mới tính theo đơn giá{' '}
              {replacing ? 'của dịch vụ thay thế' : 'của đơn'}
              {role === 'provider' ? ' (đối tác có thể báo giá khác)' : ''}.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-[#1C2928]">
              {hotel ? 'Ngày nhận phòng' : 'Bắt đầu (giờ Việt Nam)'}
              <input
                type={hotel ? 'date' : 'datetime-local'}
                disabled={extend}
                className={INPUT_CLASS}
                value={form.start}
                onChange={e => setForm({ ...form, start: e.target.value })}
              />
            </label>
            {view.endsAt && (
              <label className="block text-xs font-bold text-[#1C2928]">
                {hotel ? 'Ngày trả phòng' : 'Kết thúc (giờ Việt Nam)'}
                <input
                  type={hotel ? 'date' : 'datetime-local'}
                  className={INPUT_CLASS}
                  value={form.end}
                  onChange={e => setForm({ ...form, end: e.target.value })}
                />
              </label>
            )}
            <label className="block text-xs font-bold text-[#1C2928]">
              {view.category === 'Restaurant' ? 'Số khách' : hotel ? 'Số phòng' : 'Số xe'}
              <input
                type="number"
                min={1}
                disabled={extend}
                className={INPUT_CLASS}
                value={form.quantity}
                onChange={e => setForm({ ...form, quantity: Number(e.target.value) })}
              />
            </label>
            {hotel && !extend && (
              <div>
                <label className="block text-xs font-bold text-[#1C2928]">
                  Số khách lưu trú
                  <input
                    data-guests
                    type="number"
                    min={1}
                    max={50}
                    step={1}
                    aria-invalid={invalidGuests}
                    aria-describedby={`guest-help-${id}`}
                    className={INPUT_CLASS}
                    value={form.guests}
                    placeholder="Chưa ghi nhận"
                    onChange={e => setForm({ ...form, guests: e.target.value })}
                  />
                </label>
                <p id={`guest-help-${id}`} className={`mt-1 text-[11px] ${invalidGuests ? 'font-semibold text-[#991B1B]' : 'text-[#5B6E69]'}`}>
                  {invalidGuests ? 'Số khách phải là số nguyên từ 1 đến 50.' : 'Chỉ đổi số khách sẽ giữ nguyên số phòng. Khách sạn cần xác nhận phòng đủ chỗ.'}
                </p>
              </div>
            )}
          </div>

          {view.options.some(option => option.id !== view.serviceId) && (
            <label className="block text-xs font-bold text-[#1C2928]">
              {hotel ? 'Loại phòng' : 'Dịch vụ'}
              <select
                disabled={extend}
                className={INPUT_CLASS}
                value={form.serviceId}
                onChange={e => setForm({ ...form, serviceId: Number(e.target.value) })}
              >
                <option value={view.serviceId}>{view.serviceName} · Đã đặt</option>
                {view.options.filter(option => option.id !== view.serviceId).map(option => (
                  <option key={option.id} value={option.id}>
                    {option.name} · {formatVnd(option.priceAmount)}{PRICE_UNIT_LABELS[option.priceUnit] ?? '/' + option.priceUnit}
                  </option>
                ))}
              </select>
            </label>
          )}

          <ReturnTerms terms={selected?.terms} quantity={form.quantity} vehicle={view.category === 'Vehicle'} />

          {role === 'provider' && (
            <div>
              <label htmlFor={`change-amount-${id}`} className="block text-xs font-bold text-[#1C2928]">
                Giá mới do đối tác báo (để trống để tính tự động)
              </label>
              <VndAmountInput
                id={`change-amount-${id}`}
                wrapperClassName="mt-1"
                inputClassName={VND_INPUT_CLASS}
                placeholder="VD: 1.500.000"
                value={form.amount}
                error={amountValidation.error}
                announceError={!error}
                onValueChange={(next) => setForm({ ...form, amount: next })}
              />
            </div>
          )}

          <label className="block text-xs font-bold text-[#1C2928]">
            Ghi chú cho bên còn lại
            <textarea
              className={`${INPUT_CLASS} min-h-20 font-normal`}
              maxLength={600}
              value={form.note}
              onChange={e => setForm({ ...form, note: e.target.value })}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-send
              disabled={busy || !form.start || !Number.isInteger(form.quantity) || form.quantity < 1 || invalidGuests || invalidAmount}
              className={BTN_PRIMARY}
              onClick={propose}
            >
              {busy ? 'Đang gửi...' : 'Gửi đề xuất'}
            </button>
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => setOpen(false)}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

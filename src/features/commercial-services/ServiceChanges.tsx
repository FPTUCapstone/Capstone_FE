'use client';

import { ReturnTerms, type Terms } from './ReturnTerms';
import { useEffect, useState } from 'react';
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
type View = { id: number; version: string; category: string; startsAt: string; endsAt: string | null; quantity: number; serviceId: number;
  serviceName: string; totalPrice: number; netPrepaid: number; mode: 'any' | 'extend' | null; guests?: number | null;
  changes: { change: Change; actions: string[] }[]; options: { id: number; name: string; priceAmount: number; priceUnit: string; terms?: Terms }[] };
type Role = 'traveler' | 'provider';

const STATUS: Record<string, string> = { Pending: 'Chờ trả lời', Accepted: 'Đã áp dụng', Rejected: 'Bị từ chối', Expired: 'Đã hết hạn', Withdrawn: 'Đã rút lại' };
const ACTION: Record<string, string> = { accept: 'Đồng ý thay đổi', reject: 'Từ chối', withdraw: 'Rút đề xuất' };
const WHO: Record<string, string> = { traveler: 'Khách', provider: 'Đối tác' };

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

function Summary({ change }: { change: Change }) {
  const diff = change.amount - change.oldAmount;
  return <dl className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1">
    <dt className="font-semibold">Mục</dt><dd className="col-span-2 font-semibold">Hiện tại → Đề xuất</dd>
    <dt>Bắt đầu</dt><dd className="col-span-2">{formatVietnamDateTime(change.oldStart)} → <strong>{formatVietnamDateTime(change.start)}</strong></dd>
    {(change.end || change.oldEnd) && <><dt>Kết thúc</dt><dd className="col-span-2">{change.oldEnd ? formatVietnamDateTime(change.oldEnd) : '—'} → <strong>{change.end ? formatVietnamDateTime(change.end) : '—'}</strong></dd></>}
    <dt>{change.guests != null ? 'Số phòng' : 'Số lượng'}</dt><dd className="col-span-2">{change.oldQuantity} → <strong>{change.quantity}</strong></dd>
    {change.guests != null && <><dt>Số khách</dt><dd className="col-span-2">{change.oldGuests ?? 'Chưa ghi nhận'} → <strong>{change.guests}</strong></dd></>}
    {change.serviceId !== change.oldServiceId && <><dt>Dịch vụ</dt><dd className="col-span-2">→ <strong>{change.serviceName}</strong></dd></>}
    <dt>Giá</dt><dd className="col-span-2">{formatVnd(change.oldAmount)} → <strong>{formatVnd(change.amount)}</strong> ({diff >= 0 ? '+' : '−'}{formatVnd(Math.abs(diff))})</dd>
  </dl>;
}

/**
 * Change requests of a confirmed booking: the current terms, the history of proposals and, when allowed, a form to
 * propose a new time, end, count or service. Every answer goes through a confirmation panel that shows the old and new
 * terms, the price difference and the deadline.
 */
export function ServiceChanges({ role, id, onChanged }: { role: Role; id: number; onChanged?: () => void }) {
  const [view, setView] = useState<View | null>(null);
  const [revision, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ change: Change; decision: string } | null>(null);
  const [form, setForm] = useState({ start: '', end: '', quantity: 1, guests: '', serviceId: 0, amount: '', note: '' });
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    request<View>(role, id).then(data => { if (alive) { setView(data); fail(false); } }).catch(() => { if (alive) fail(true); });
    return () => { alive = false; };
  }, [role, id, revision]);

  if (failed) return <button type="button" className="underline" onClick={() => refresh(v => v + 1)}>Tải lại yêu cầu thay đổi</button>;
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

  const startForm = () => {
    setForm({ start: hotel ? toVietnamLocal(view.startsAt).slice(0, 10) : toVietnamLocal(view.startsAt),
      end: view.endsAt ? (hotel ? toVietnamLocal(view.endsAt).slice(0, 10) : toVietnamLocal(view.endsAt)) : '',
      quantity: view.quantity, guests: view.guests?.toString() ?? '', serviceId: view.serviceId, amount: '', note: '' });
    setError(''); setNotice(''); setOpen(true);
  };
  const run = async (action: () => Promise<View>, done: string) => {
    setBusy(true); setError('');
    try {
      const next = await action();
      setView(next); setOpen(false); setConfirm(null); setReason(''); setNotice(done); onChanged?.();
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

  return <section aria-label={`Thay đổi đơn SR-${view.id}`} data-changes={view.id}
    className="my-4 space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-slate-900 [overflow-wrap:anywhere]">
    <h3 className="font-bold">Thay đổi đơn · SR-{view.id}</h3>
    <p>Hiện tại: {formatVietnamDateTime(view.startsAt)}{view.endsAt ? ` → ${formatVietnamDateTime(view.endsAt)}` : ''} · {view.quantity}{hotel && ` phòng · ${view.guests == null ? 'Chưa ghi nhận số khách' : view.guests + ' khách'}`} · {view.serviceName} · {formatVnd(view.totalPrice)}</p>
    {notice && <p role="status" className="font-semibold">{notice}</p>}
    {error && <p role="alert" className="font-semibold text-red-800">{error}</p>}
    {view.changes.slice().reverse().map(({ change, actions }) => <article key={change.id} data-change={change.id} className="space-y-2 rounded-lg bg-white p-3">
      <p className="font-semibold">#{change.id} · {WHO[change.by]} đề xuất · {STATUS[change.status] ?? change.status}
        {change.status === 'Pending' && ` · trả lời trước ${formatVietnamDateTime(change.expiresAt)}`}</p>
      <Summary change={change}/>
      {change.status === 'Pending' && <ReturnTerms terms={change.terms} quantity={change.quantity} vehicle={view.category === 'Vehicle'}/>}
      {change.note && <p>Ghi chú: {change.note}</p>}
      {change.reason && <p>Phản hồi: {change.reason}</p>}
      {change.status === 'Accepted' && (change.refund > 0 || change.due > 0) && <p>
        {change.refund > 0 ? `Đối tác hoàn ${formatVnd(change.refund)} qua quy trình hoàn tiền.`
          : change.extension ? `Phí gia hạn tại chỗ: ${formatVnd(change.due)}.`
          : `Còn phải trả tại chỗ khi áp dụng: ${formatVnd(change.due)}.`}</p>}
      <div className="flex flex-wrap gap-2">{actions.map(action => <button key={action} type="button" data-decision={action} disabled={busy}
        className="rounded-lg bg-indigo-900 px-3 py-2 font-semibold text-white" onClick={() => { setConfirm({ change, decision: action }); setReason(''); }}>{ACTION[action]}</button>)}</div>
    </article>)}
    {confirm && <div role="dialog" aria-modal="false" aria-label="Xác nhận trả lời đề xuất" className="space-y-2 rounded-lg border border-indigo-300 bg-white p-3">
      <strong>{ACTION[confirm.decision]} #{confirm.change.id}?</strong>
      <Summary change={confirm.change}/>
      <ReturnTerms terms={confirm.change.terms} quantity={confirm.change.quantity} vehicle={view.category === 'Vehicle'}/>
      {confirm.decision === 'accept' && <p>Hệ thống kiểm tra lại chỗ trống ngay khi bạn đồng ý. Nếu hết chỗ, đơn hiện tại được giữ nguyên.
        {confirm.change.amount < confirm.change.oldAmount && view.netPrepaid > confirm.change.amount ? ' Khoản trả trước vượt giá mới sẽ được hoàn theo chính sách hủy đã áp dụng cho đơn.' : ''}
        {confirm.change.amount > confirm.change.oldAmount ? ` Phần chênh ${formatVnd(confirm.change.amount - confirm.change.oldAmount)} thanh toán tại chỗ, không thu trực tuyến.` : ''}</p>}
      {confirm.decision !== 'accept' && <label className="block">Lý do (không bắt buộc)
        <textarea className="block w-full rounded border p-2" maxLength={600} value={reason} onChange={e => setReason(e.target.value)}/></label>}
      <button type="button" data-confirm disabled={busy} className="rounded bg-indigo-900 px-3 py-2 text-white disabled:opacity-40" onClick={decide}>Xác nhận</button>
      <button type="button" className="ml-3" disabled={busy} onClick={() => setConfirm(null)}>Đóng</button>
    </div>}
    {view.mode && !open && !confirm && <button type="button" data-propose className="rounded-lg bg-indigo-900 px-3 py-2 font-semibold text-white" onClick={startForm}>
      {extend ? 'Đề xuất gia hạn' : 'Đề xuất thay đổi'}</button>}
    {open && <div className="space-y-2 rounded-lg bg-white p-3">
      <strong>{extend ? 'Gia hạn thời gian kết thúc' : 'Đề xuất thay đổi'}</strong>
      <p>Đơn hiện tại được giữ nguyên cho đến khi bên còn lại đồng ý. Giá mới tính theo đơn giá {replacing ? 'của dịch vụ thay thế' : 'của đơn'}{role === 'provider' ? ' (đối tác có thể báo giá khác)' : ''}.</p>
      <label className="block">{hotel ? 'Ngày nhận phòng' : 'Bắt đầu (giờ Việt Nam)'}
        <input type={hotel ? 'date' : 'datetime-local'} disabled={extend} className="block w-full rounded border p-2" value={form.start}
          onChange={e => setForm({ ...form, start: e.target.value })}/></label>
      {view.endsAt && <label className="block">{hotel ? 'Ngày trả phòng' : 'Kết thúc (giờ Việt Nam)'}
        <input type={hotel ? 'date' : 'datetime-local'} className="block w-full rounded border p-2" value={form.end}
          onChange={e => setForm({ ...form, end: e.target.value })}/></label>}
      <label className="block">{view.category === 'Restaurant' ? 'Số khách' : hotel ? 'Số phòng' : 'Số xe'}
        <input type="number" min={1} disabled={extend} className="block w-full rounded border p-2" value={form.quantity}
          onChange={e => setForm({ ...form, quantity: Number(e.target.value) })}/></label>
      {hotel && !extend && <>
        <label className="block">Số khách lưu trú
          <input data-guests type="number" min={1} max={50} step={1} aria-invalid={invalidGuests} aria-describedby={`guest-help-${id}`}
            className="block w-full rounded border p-2" value={form.guests} placeholder="Chưa ghi nhận"
            onChange={e => setForm({ ...form, guests: e.target.value })}/></label>
        <p id={`guest-help-${id}`} className={invalidGuests ? 'text-red-800' : 'text-slate-700'}>
          {invalidGuests ? 'Số khách phải là số nguyên từ 1 đến 50.' : 'Chỉ đổi số khách sẽ giữ nguyên số phòng. Khách sạn cần xác nhận phòng đủ chỗ.'}
        </p>
      </>}
      {view.options.some(option => option.id !== view.serviceId) && <label className="block">{hotel ? 'Loại phòng' : 'Dịch vụ'}
        <select disabled={extend} className="block w-full rounded border p-2" value={form.serviceId} onChange={e => setForm({ ...form, serviceId: Number(e.target.value) })}>
          <option value={view.serviceId}>{view.serviceName} · Đã đặt</option>
          {view.options.filter(option => option.id !== view.serviceId).map(option =>
            <option key={option.id} value={option.id}>{option.name} · {formatVnd(option.priceAmount)}{PRICE_UNIT_LABELS[option.priceUnit] ?? '/' + option.priceUnit}</option>)}</select></label>}
      <ReturnTerms terms={selected?.terms} quantity={form.quantity} vehicle={view.category === 'Vehicle'}/>
      {role === 'provider' && (
        <div>
          <label htmlFor={`change-amount-${id}`} className="block">
            Giá mới do đối tác báo (để trống để tính tự động)
          </label>
          <VndAmountInput
            id={`change-amount-${id}`}
            wrapperClassName="mt-1"
            inputClassName="block w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-900 placeholder:text-slate-400"
            placeholder="VD: 1.500.000"
            value={form.amount}
            error={amountValidation.error}
            announceError={!error}
            onValueChange={(next) => setForm({ ...form, amount: next })}
          />
        </div>
      )}
      <label className="block">Ghi chú cho bên còn lại
        <textarea className="block w-full rounded border p-2" maxLength={600} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })}/></label>
      <button type="button" data-send disabled={busy || !form.start || !Number.isInteger(form.quantity) || form.quantity < 1 || invalidGuests || invalidAmount} className="rounded bg-indigo-900 px-3 py-2 text-white disabled:opacity-40" onClick={propose}>Gửi đề xuất</button>
      <button type="button" className="ml-3" disabled={busy} onClick={() => setOpen(false)}>Đóng</button>
    </div>}
  </section>;
}

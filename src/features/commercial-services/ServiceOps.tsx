'use client';

import { ReturnTerms, type LatePolicy } from './ReturnTerms';
import { useEffect, useState } from 'react';
import { VndAmountInput } from '@/components/ui/VndAmountInput';
import { validateVndAmount } from '@/lib/vndInput';
import { CommercialServiceApiError, commercialServiceRequest, formatVnd, formatVietnamDateTime } from './commercialServiceApi';
import { WorkflowError, workflowRequest } from '@/features/hotel-service-provider/services/workflowClient';

const MAX_OPS_AMOUNT = 9_999_999_999;

type Entry = { action: string; at: string; role: string; note: string; amount: number };
export type BillLine = { name: string; kind: 'item' | 'surcharge' | 'discount' | 'damage'; quantity: number; unitPrice: number };
type BillLineDraft = { name: string; kind: BillLine['kind']; quantity: number; unitPriceText: string };
export type UseState = { stage: string; vehicle: boolean; security: number; balance: number; deduction: number;
  delivery?: string; issue?: string; entries: Entry[]; restaurant?: boolean; bill?: number; lines?: BillLine[] | null;
  due?: number; reported?: boolean; collected?: number; outstanding?: number; added?: number; guests?: number | null; latePolicy?: LatePolicy | null; lateFee?: number };
type Row = { lateFeePreview?: number; endsAt?: string | null; id: number; name: string; version: string; state: UseState; actions: string[]; status?: string;
  totalPrice?: number; amountPaid?: number; refundAmount?: number; refundSettled?: number };
type Role = 'traveler' | 'provider' | 'admin';
const actors: Record<string, string> = { traveler: 'Khách', provider: 'Đối tác', admin: 'Nhân viên', system: 'TripMate' };
const stages: Record<string,string> = {
  Correct:'Đối tác cần sửa biên bản thu tiền', Ready:'Chờ bàn giao', Delivery:'Chờ duyệt giao xe', Receipt:'Chờ khách xác nhận bàn giao và tiền đã thu',
  Active:'Đang sử dụng', Condition:'Chờ khách duyệt biên bản trả', Repay:'Đối tác cần hoàn tiền bảo đảm',
  Refund:'Chờ khách xác nhận tiền hoàn', Closed:'Đã quyết toán', Resolved:'Đã xử lý phản ánh', NoShow:'Đã ghi nhận khách không đến',
  Overturned:'Ghi nhận vắng mặt đã bị hủy', Payment:'Chờ thanh toán phần còn lại tại chỗ',
};
const restaurantStages: Record<string,string> = {
  Ready:'Chờ khách đến nhận bàn', Seated:'Khách đã nhận bàn', Bill:'Chờ khách xác nhận hóa đơn',
  Closed:'Đã thanh toán theo hóa đơn', NoShow:'Đã ghi nhận khách không đến', Resolved:'Đã xử lý phản ánh',
};
const issues: Record<string,string> = { Seating:'Báo không được nhận bàn', Bill:'Hóa đơn bị phản đối', Quality:'Phản ánh chất lượng',
  Payment:'Đối chiếu thanh toán', NoShow:'Khách phản đối ghi nhận vắng mặt', Overdue:'Biên bản quá hạn', Condition:'Biên bản trả bị phản đối',
  Receipt:'Biên bản bàn giao bị phản đối', Refund:'Khách báo chưa nhận đủ tiền hoàn', Repay:'Khách báo chưa được hoàn bảo đảm' };
const kinds: Record<BillLine['kind'], string> = { item: 'Món / dịch vụ', surcharge: 'Phụ thu', discount: 'Giảm giá', damage: 'Bồi thường' };
const lineTotal = (line: BillLine) => Math.round(line.quantity * line.unitPrice * 100) / 100 * (line.kind === 'discount' ? -1 : 1);
const call = (role: Role, id?: number, init?: RequestInit) => {
  const path = '/' + role + '/service-ops' + (id ? '/' + id : '');
  return role === 'traveler' ? commercialServiceRequest<Row[]>(path, init) : workflowRequest('/api' + path, init) as Promise<Row[]>;
};
export const opsError = (err: unknown, fallback: string) =>
  err instanceof WorkflowError ? err.title ?? err.message : err instanceof CommercialServiceApiError ? err.message : fallback;

export function ServiceOps({ role, id, onState, onChange }: { onChange?: (row: Row) => void; role: Role; id?: number; onState?: (s: UseState) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [revision, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [warning, setWarning] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  useEffect(() => {
    let alive = true;
    const query = role === 'admin' && !id && (page > 1 || search) ? '?' + new URLSearchParams({ page: String(page), ...(search ? { q: search } : {}) }) : '';
    (role === 'admin' && !id ? workflowRequest('/api/admin/service-ops' + query) as Promise<Row[]> : call(role,id)).then(data => {
      if (!alive) return;
      setRows(data.filter(row => row.state));
      if (data[0]?.state) onState?.(data[0].state);
      fail(false);
    }).catch(() => { if (alive) fail(true); });
    return () => { alive = false; };
  }, [role,id,revision,onState,page,search]);
  if (failed) return <>
    {warning && <p role="alert" className="my-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{warning}</p>}
    <button type="button" onClick={() => { setWarning(''); refresh(v=>v+1); }}>Tải lại biên bản dịch vụ</button>
  </>;
  return <>
    {warning && <p role="alert" className="my-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{warning}</p>}
    {role === 'admin' && !id && <div className="my-3 flex flex-wrap items-center gap-3 text-sm">
      <label>Tìm mã đơn <input aria-label="Tìm mã đơn" className="ml-1 rounded border px-2 py-1" placeholder="SR-123"
        onKeyDown={e => { if (e.key === 'Enter') { setPage(1); setSearch((e.target as HTMLInputElement).value.trim()); } }}/></label>
      <button type="button" className="underline disabled:opacity-40" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Trang trước</button>
      <span>Trang {page}</span>
      <button type="button" className="underline disabled:opacity-40" disabled={rows.length < 50} onClick={() => setPage(p => p + 1)}>Trang sau</button>
    </div>}
    {role === 'admin' && !id && rows.length === 0 && <p className="text-sm text-slate-600">Không có vụ việc dịch vụ cần xử lý.</p>}
    {rows.map(row => <UseCard key={row.id + row.version} row={row} role={role}
      reload={() => { setWarning(''); refresh(v=>v+1); }}
      onError={msg => { setWarning(msg); refresh(v=>v+1); }}
      update={next => {
        setWarning('');
        if (role === "admin") refresh(v=>v+1);
        setRows(list => list.flatMap(item => item.id !== next.id ? [item] : role === 'admin' ? [] : [next]));
        onState?.(next.state);
        onChange?.(next);
      }}/>)}
  </>;
}

/** What the traveler has paid, what was collected and what is still owed or owed back, from the server's figures. */
function Money({ row }: { row: Row }) {
  const s = row.state;
  const prepaid = row.amountPaid ?? 0;
  const refund = (row.refundAmount ?? 0) - (row.refundSettled ?? 0);
  const items: [string, number][] = [];
  // No bill line before the restaurant issued one: an empty "0 ₫" total would read as nothing to pay.
  const billed = (s.bill ?? 0) > 0 || ['Bill','Payment','Closed','Resolved'].includes(s.stage);
  if (billed && (s.restaurant || (s.bill ?? 0) > 0)) items.push([s.restaurant ? 'Tổng hóa đơn' : 'Phụ thu khi trả', s.bill ?? 0]);
  if (prepaid > 0) items.push(['Đã trả trước qua TripMate', prepaid]);
  if ((s.collected ?? 0) > 0) items.push(['Đã thu tại chỗ (đối tác xác nhận)', s.collected ?? 0]);
  if ((s.added ?? 0) > 0) items.push(['Phát sinh do thay đổi đơn', s.added ?? 0]);
  if (s.stage === 'Payment' || (s.due ?? 0) > 0) items.push(['Còn phải thanh toán', s.due ?? 0]);
  if ((s.outstanding ?? 0) > 0) items.push(['Kết luận chưa thanh toán', s.outstanding ?? 0]);
  if (refund > 0) items.push(['Đối tác còn phải hoàn', refund]);
  if ((row.refundSettled ?? 0) > 0) items.push(['Đã hoàn', row.refundSettled ?? 0]);
  if (!items.length) return null;
  return <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg bg-white p-3">
    {items.map(([label, value]) => <div key={label} className="contents"><dt>{label}</dt><dd className="text-right font-semibold">{formatVnd(value)}</dd></div>)}
  </dl>;
}

function Lines({ lines }: { lines: BillLine[] }) {
  return <table className="w-full table-fixed border-collapse rounded-lg bg-white text-left text-xs">
    <caption className="sr-only">Bảng kê</caption>
    <thead><tr><th className="p-2">Khoản</th><th className="w-20 p-2">Loại</th><th className="w-12 p-2">SL</th><th className="w-24 p-2 text-right">Đơn giá</th><th className="w-24 p-2 text-right">Thành tiền</th></tr></thead>
    <tbody>{lines.map((line, i) => <tr key={i} className="border-t">
      <td className="p-2">{line.name}</td><td className="p-2">{kinds[line.kind] ?? line.kind}</td><td className="p-2">{line.quantity}</td>
      <td className="p-2 text-right">{formatVnd(line.unitPrice)}</td><td className="p-2 text-right">{formatVnd(lineTotal(line))}</td></tr>)}</tbody>
    <tfoot><tr className="border-t font-semibold"><td className="p-2" colSpan={4}>Tổng</td><td className="p-2 text-right">{formatVnd(lines.reduce((sum, line) => sum + lineTotal(line), 0))}</td></tr></tfoot>
  </table>;
}

function validateLineUnitPrice(raw: string) {
  return validateVndAmount(raw, {
    label: 'Đơn giá',
    required: true,
    min: 0,
    max: MAX_OPS_AMOUNT,
  });
}

function LineEditor({ lines, onChange }: { lines: BillLineDraft[]; onChange: (lines: BillLineDraft[]) => void }) {
  const set = (i: number, patch: Partial<BillLineDraft>) => onChange(lines.map((line, j) => j === i ? { ...line, ...patch } : line));
  const computedTotal = lines.reduce((sum, line) => {
    const unitPrice = validateLineUnitPrice(line.unitPriceText).value ?? 0;
    return sum + lineTotal({ name: line.name, kind: line.kind, quantity: line.quantity, unitPrice });
  }, 0);
  return <fieldset className="space-y-2">
    <legend className="font-semibold">Bảng kê (tổng do máy chủ kiểm tra lại)</legend>
    {lines.map((line, i) => {
      const priceValidation = validateLineUnitPrice(line.unitPriceText);
      const priceError = line.unitPriceText.trim() !== '' ? priceValidation.error : null;
      return <div key={i} className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[2fr_1fr_0.6fr_1.2fr_auto]">
        <input aria-label={'Tên khoản ' + (i + 1)} className="rounded border p-2" maxLength={120} value={line.name} onChange={e => set(i, { name: e.target.value })}/>
        <select aria-label={'Loại khoản ' + (i + 1)} className="rounded border p-2" value={line.kind} onChange={e => set(i, { kind: e.target.value as BillLine['kind'] })}>
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <input aria-label={'Số lượng ' + (i + 1)} type="number" min={1} step={1} className="rounded border p-2" value={line.quantity} onChange={e => set(i, { quantity: Number(e.target.value) })}/>
        <VndAmountInput
          aria-label={'Đơn giá ' + (i + 1)}
          wrapperClassName=""
          inputClassName="w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-900"
          placeholder="0"
          value={line.unitPriceText}
          error={priceError}
          announceError={false}
          onValueChange={(next) => set(i, { unitPriceText: next })}
        />
        <button type="button" className="py-2 underline" onClick={() => onChange(lines.filter((_, j) => j !== i))}>Xóa</button>
      </div>;
    })}
    <button type="button" className="underline" onClick={() => onChange([...lines, { name: '', kind: 'item', quantity: 1, unitPriceText: '0' }])}>Thêm khoản</button>
    <p className="font-semibold">Tổng {formatVnd(computedTotal)}</p>
  </fieldset>;
}

function UseCard({ row, role, reload, onError, update }: { row: Row; role: Role; reload: () => void; onError: (msg: string) => void; update: (r: Row) => void }) {
  const [action, select] = useState('');
  const [note, describe] = useState('');
  const [amount, enter] = useState('');
  const [lines, setLines] = useState<BillLineDraft[]>([]);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const s = row.state;
  const restaurant = !!s.restaurant;
  const stay = !s.vehicle && !restaurant;
  const bill = s.bill ?? 0;
  const due = s.due ?? 0;
  const labels: Record<string,string> = {
    escalate:'Nhờ nhân viên đối soát', request:'Yêu cầu giao xe miễn phí', withdraw:'Rút yêu cầu giao xe', deliver:'Đồng ý giao xe', decline:'Từ chối giao xe',
    start:s.vehicle?'Bàn giao xe':'Nhận phòng', receive:'Đã nhận và thanh toán đúng', dispute:'Báo sai lệch',
    finish:s.vehicle?'Lập biên bản trả xe':'Trả phòng', agree:'Đồng ý biên bản', assess:'Chốt mức khấu trừ',
    repay:'Ghi nhận hoàn bảo đảm', received:'Đã nhận đủ tiền bảo đảm', complain:'Phản ánh chất lượng',
    resolve:'Trả lời và đóng phản ánh', verify:'Đã xác minh đầy đủ', retry:'Yêu cầu thực hiện lại',
    unserved: s.vehicle ? 'Báo chưa được giao xe' : 'Báo không được nhận phòng', noshow:'Ghi nhận khách không đến',
    paid:'Tôi đã thanh toán phần còn lại', collect:'Xác nhận đã nhận đủ tiền', unpaid: role === 'admin' ? 'Kết luận chưa thanh toán' : 'Báo chưa nhận được tiền',
    collected:'Xác nhận đã thu (có chứng từ)', contest:'Phản đối ghi nhận vắng mặt', uphold:'Giữ ghi nhận vắng mặt', overturn:'Ghi nhận sai: hủy và hoàn tiền',
    ...(s.issue === 'Seating' && !restaurant ? { verify: 'Lỗi đối tác: hủy và hoàn tiền', retry: 'Đối tác không có lỗi: tiếp tục' } : {}),
    ...(s.issue === 'Overdue' ? { retry: 'Nhắc hai bên tiếp tục' } : {}),
    ...(stay ? { assess: 'Chốt phụ thu' } : {}),
    ...(restaurant ? {
      seat:'Khách đã đến, nhận bàn', unserved:'Báo chưa được nhận bàn',
      bill:'Lập hóa đơn thực tế', agree:'Đồng ý hóa đơn', escalate:'Nhờ nhân viên xử lý',
      assess:'Chốt số tiền hóa đơn', complain:'Phản ánh / khiếu nại',
      verify: s.stage === 'Ready' ? 'Lỗi nhà hàng: hủy và hoàn tiền' : 'Đã xác minh',
      retry: s.issue === 'Overdue' ? 'Nhắc hai bên tiếp tục' : 'Nhà hàng không có lỗi: tiếp tục',
    } : {}),
  };
  const itemised = action === 'bill' || (action === 'finish' && stay);
  const resolvedLines: BillLine[] = lines.map((line) => ({
    name: line.name,
    kind: line.kind,
    quantity: line.quantity,
    unitPrice: validateLineUnitPrice(line.unitPriceText).value ?? -1,
  }));
  const invalidLinePrices = lines.some((line) => validateLineUnitPrice(line.unitPriceText).error !== null);
  const total = resolvedLines.reduce((sum, line) => sum + lineTotal({ ...line, unitPrice: Math.max(0, line.unitPrice) }), 0);
  const money = !itemised && (action === 'start' || action === 'repay' || (action === 'finish' && s.security > 0) || action === 'assess'
    || action === 'collect' || action === 'collected');
  const fixed = action === 'start' ? s.balance + s.security : action === 'repay' ? s.security - s.deduction
    : action === 'collect' || action === 'collected' ? due : null;
  const limit = action === 'assess' ? (restaurant || stay ? bill : Math.max(bill, s.deduction)) : s.security;
  const amountLabel = action === 'assess' && (restaurant || stay || bill > 0) ? 'Số tiền chốt' : 'Số tiền khấu trừ';
  const amountValidation = money && fixed === null
    ? validateVndAmount(amount, {
        label: amountLabel,
        required: true,
        min: 0,
        max: Math.floor(Math.max(0, limit)),
      })
    : { value: null, error: null };
  const value = itemised ? total : !money ? 0 : fixed ?? (amountValidation.value ?? Number.NaN);
  const optional = ['deliver','withdraw','agree','receive','received','collect'].includes(action);
  const needsBasis = ['assess','collected','uphold','overturn'].includes(action) || (role === 'admin' && action === 'unpaid')
    || (action === 'finish' && value > 0) || (action === 'bill' && value !== row.totalPrice);
  const minNote = optional ? 0 : needsBasis ? 15 : 5;
  const duplicateLateFee = action === 'finish' && itemised && !!s.latePolicy && resolvedLines.some(line =>
    lineTotal(line) > 0 && /(?:trả(?:\s+(?:phòng|xe))?|phí)\s+(?:trễ|muộn)|late[\s-]*(?:check[\s-]*out|return|fee)/iu.test(line.name));
  const invalid = busy || duplicateLateFee || note.trim().length < minNote || !Number.isFinite(value) || value < 0
    || (itemised && ((action === 'bill' && lines.length === 0) || invalidLinePrices || resolvedLines.some(line => !line.name.trim() || !Number.isInteger(line.quantity) || line.quantity <= 0 || line.unitPrice < 0)))
    || (money && fixed === null && (amountValidation.error !== null || amountValidation.value === null));
  const submit = async () => {
    wait(true);
    try {
      const [next] = await call(role,row.id,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:row.version,action,note,amount:value,...(itemised ? { lines: resolvedLines } : {})})});
      update(next);
    } catch (err) {
      const message = opsError(err, 'Chưa ghi nhận. Kiểm tra số tiền, mã giao dịch và tải lại nếu đơn đã thay đổi.');
      warn(message);
      onError(message);
    }
    finally { wait(false); }
  };
  const stage = (restaurant ? restaurantStages[s.stage] : undefined) ?? stages[s.stage] ?? s.stage;
  return <section data-use={row.id} className="my-4 min-w-0 space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-900 [overflow-wrap:anywhere]">
    <h3 className="font-bold">Biên bản dịch vụ · SR-{row.id} · {row.name}</h3>
    <p className="font-semibold" role="status">{s.issue ? `Chờ nhân viên xử lý (${s.issue === 'Seating' && !restaurant ? 'Báo chưa được phục vụ' : issues[s.issue] ?? s.issue}) · ` : ''}{s.stage === 'Payment' && s.reported ? 'Khách báo đã thanh toán, chờ đối tác xác nhận đã nhận' : stage}</p>
    {s.delivery && <p>{s.stage==='Delivery'?'Đề xuất':'Giao xe tại'} · {s.delivery}</p>}
    {restaurant ? <p>Dự kiến trả tại nhà hàng {formatVnd(s.balance)}</p>
      : <p>Phí dịch vụ tại chỗ {formatVnd(s.balance)} · Bảo đảm {formatVnd(s.security)} · Tổng thu khi nhận {formatVnd(s.balance + s.security)}</p>}
    {stay && s.guests != null && <p>{s.guests} khách lưu trú</p>}
    {s.latePolicy && <ReturnTerms terms={{ securityPerUnit: 0, policy: s.latePolicy }} quantity={1} vehicle={s.vehicle}/>}
    {s.latePolicy && row.endsAt && <p>Hạn trả {formatVietnamDateTime(row.endsAt)}
      {s.stage === 'Active' && <> · Tạm tính trả trễ {formatVnd(row.lateFeePreview ?? 0)}. Phí được chốt theo giờ hệ thống khi lập biên bản trả. Không nhập lại vào phụ thu.</>}
    </p>}
    {!!s.lateFee && <p data-late-fee>Phí trả trễ tự động {formatVnd(s.lateFee)} · Đã tính trong bảng kê trước điều chỉnh.</p>}
    {s.security > 0 && ['Condition','Payment','Repay','Refund','Closed','Resolved'].includes(s.stage) &&
      <p>{s.stage === 'Condition' && 'Dự kiến · '}Khấu trừ {formatVnd(s.deduction)} · Hoàn bảo đảm {formatVnd(s.security - s.deduction)}</p>}
    {!!s.lines?.length && <Lines lines={s.lines}/>}
    <Money row={row}/>
    {s.stage==='Ready' && <p>{restaurant
      ? 'Nhà hàng ghi nhận khách đến từ 60 phút trước giờ hẹn nếu còn bàn. Bàn được giữ 15 phút sau giờ hẹn; sau đó nhà hàng mới được ghi nhận khách không đến.'
      : 'Đối tác có thể ghi nhận bàn giao từ giờ bắt đầu. Tải lại khi đến giờ.'}</p>}
    {restaurant && s.stage==='Bill' && <p>Kiểm tra bảng kê. Khoản đã trả trước trên TripMate được trừ một lần; nếu đã trả thừa, nhà hàng phải hoàn phần chênh lệch.</p>}
    {s.stage==='Payment' && <p>Đồng ý số tiền chưa phải xác nhận đã thu. Đơn chỉ hoàn tất khi đối tác xác nhận đã nhận {formatVnd(due)} hoặc nhân viên kết luận có chứng từ.</p>}
    {s.stage==='Closed' && <p>Khách có thể phản ánh trong 7 ngày từ khi quyết toán.</p>}
    {s.stage==='NoShow' && row.actions.includes('contest') && <p>Nếu bạn đã đến hoặc đối tác ghi nhầm, hãy phản đối trong 7 ngày. Nhân viên TripMate sẽ xem căn cứ của hai bên.</p>}
    {s.entries.map((e,i)=><div key={i} className="border-t border-teal-200 pt-2">
      <small>{formatVietnamDateTime(e.at)} · {actors[e.role] ?? e.role}</small>
      <p>{labels[e.action] ?? (e.action === 'remind' ? 'Nhắc hoàn tất biên bản' : e.action === 'overdue' ? 'Chuyển nhân viên do quá hạn' : e.action === 'change' ? 'Áp dụng thay đổi đơn' : e.action)} {e.amount>0 && formatVnd(e.amount)} {e.note && ' · '+e.note}</p>
    </div>)}
    <div className="flex flex-wrap gap-2">{row.actions.map(a=><button key={a} data-action={a} disabled={busy}
      type="button" className="rounded-lg bg-teal-900 px-3 py-2 font-semibold text-white"
      onClick={()=>{select(a);describe('');enter('');warn('');setLines(a==='bill'||(a==='finish'&&stay)?[{ name: a==='bill'?'':'Phụ thu', kind: a==='bill'?'item':'surcharge', quantity: 1, unitPriceText: '0' }]:[]);}}>{labels[a] ?? a}</button>)}
      <button type="button" disabled={busy} className="underline" onClick={reload}>Cập nhật biên bản</button></div>
    {action && <div className="space-y-2 rounded-lg bg-white p-3">
      <strong>{labels[action] ?? action}</strong>
      {itemised && (action === 'finish' && stay
        ? <p>Không có phụ thu thì xóa hết các dòng và lập biên bản với tổng 0.</p> : null)}
      {itemised && <LineEditor lines={lines} onChange={setLines}/>}
      {duplicateLateFee && <p role="alert">Hệ thống đã tính phí trả trễ. Hãy xóa dòng phí nhập thêm để tránh thu hai lần.</p>}
      {!optional && <label className="block">{action==='request'?'Địa chỉ giao xe, không phụ thu. Nếu bị từ chối, nhận tại điểm ban đầu.':
        action==='start'?(s.vehicle?'Biển số, số km, xăng, hiện trạng xe và chứng từ thu':'Phòng, hiện trạng và chứng từ thu'):
        action==='repay'?'Mã giao dịch hoặc biên nhận đã hoàn':
        action==='finish'&&stay?'Giờ trả phòng, tình trạng phòng và căn cứ phụ thu':
        action==='finish'?'Tình trạng khi trả và căn cứ thiệt hại nếu có khấu trừ':
        action==='seat'?'Số khách thực tế, bàn hoặc khu vực, giờ đến':
        action==='bill'?'Căn cứ hóa đơn, nhất là khi khác giá dự kiến':
        action==='noshow'?'Đã liên hệ khách thế nào, giờ ghi nhận':
        action==='paid'?'Hình thức và thời điểm thanh toán (tiền mặt, chuyển khoản...)':
        action==='unpaid'?(role==='admin'?'Căn cứ kết luận chưa thanh toán':'Số tiền chưa nhận được và cách bạn đã kiểm tra'):
        action==='collected'?'Chứng từ đã đối chiếu (sao kê, biên nhận có chữ ký...)':
        action==='contest'?'Bạn đã đến lúc nào, ai đã tiếp, căn cứ (tin nhắn, hóa đơn...)':
        action==='unserved'?'Chuyện gì đã xảy ra (không tìm thấy đặt chỗ, hết chỗ, thu thêm ngoài thỏa thuận...)':'Lý do, căn cứ hoặc kết luận xử lý'} ({minNote}–600 ký tự)
        <textarea className="block w-full rounded border p-2" maxLength={600} value={note} onChange={e=>describe(e.target.value)}/></label>}
      {money && (fixed !== null
        ? <p>Số tiền: <strong>{formatVnd(fixed)}</strong></p>
        : <div>
            <label htmlFor={`ops-amount-${row.id}`} className="block">
              {action==='assess'&&(restaurant||stay||bill>0)?'Số tiền chốt, tối đa':'Khấu trừ tối đa'} {formatVnd(limit)}
            </label>
            <VndAmountInput
              id={`ops-amount-${row.id}`}
              wrapperClassName="mt-1"
              inputClassName="block w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-900"
              placeholder="0"
              value={amount}
              error={amount.trim() !== '' ? amountValidation.error : null}
              announceError={!error}
              onValueChange={enter}
            />
          </div>)}
      {error && <p role="alert">{error}</p>}
      <button type="button" data-save className="rounded bg-teal-900 px-3 py-2 text-white disabled:opacity-40" disabled={invalid} onClick={submit}>Xác nhận ghi nhận</button>
      <button type="button" className="ml-3" disabled={busy} onClick={()=>select('')}>Đóng</button>
    </div>}
  </section>;
}

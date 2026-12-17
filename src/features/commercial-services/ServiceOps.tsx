'use client';

import { useEffect, useState } from 'react';
import { commercialServiceRequest, formatVnd, formatVietnamDateTime } from './commercialServiceApi';
import { workflowRequest } from '@/features/hotel-service-provider/services/workflowClient';

type Entry = { action: string; at: string; role: string; note: string; amount: number };
export type UseState = { stage: string; vehicle: boolean; security: number; balance: number; deduction: number;
  delivery?: string; issue?: string; entries: Entry[] };
type Row = { id: number; name: string; version: string; state: UseState; actions: string[] };
type Role = 'traveler' | 'provider' | 'admin';
const actors = { traveler: 'Khách', provider: 'Đối tác', admin: 'Nhân viên' };
const stages: Record<string,string> = {
  Correct:'Đối tác cần sửa biên bản thu tiền', Ready:'Chờ bàn giao', Delivery:'Chờ duyệt giao xe', Receipt:'Chờ khách xác nhận bàn giao và tiền đã thu',
  Active:'Đang sử dụng', Condition:'Chờ khách duyệt biên bản trả', Repay:'Đối tác cần hoàn tiền bảo đảm',
  Refund:'Chờ khách xác nhận tiền hoàn', Closed:'Đã quyết toán', Resolved:'Đã xử lý phản ánh',
};
const call = (role: Role, id?: number, init?: RequestInit) => {
  const path = '/' + role + '/service-ops' + (id ? '/' + id : '');
  return role === 'traveler' ? commercialServiceRequest<Row[]>(path, init) : workflowRequest('/api' + path, init) as Promise<Row[]>;
};

export function ServiceOps({ role, id, onState, onChange }: { onChange?: (row: Row) => void; role: Role; id?: number; onState?: (s: UseState) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [revision, refresh] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let alive = true;
    call(role,id).then(data => {
      if (!alive) return;
      setRows(data.filter(row => row.state));
      if (data[0]?.state) onState?.(data[0].state);
      fail(false);
    }).catch(() => { if (alive) fail(true); });
    return () => { alive = false; };
  }, [role,id,revision,onState]);
  if (failed) return <button type="button" onClick={() => refresh(v=>v+1)}>Tải lại biên bản dịch vụ</button>;
  return <>{rows.map(row => <UseCard key={row.id + row.version} row={row} role={role}
    reload={() => refresh(v=>v+1)} update={next => {
      if (role === "admin") refresh(v=>v+1);
      setRows(list => list.flatMap(item => item.id !== next.id ? [item] : role === 'admin' ? [] : [next]));
      onState?.(next.state);
      onChange?.(next);
    }}/>)}</>;
}

function UseCard({ row, role, reload, update }: { row: Row; role: Role; reload: () => void; update: (r: Row) => void }) {
  const [action, select] = useState('');
  const [note, describe] = useState('');
  const [amount, enter] = useState('');
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const s = row.state;
  const labels: Record<string,string> = {
    escalate:'Nhờ nhân viên đối soát', request:'Yêu cầu giao xe miễn phí', withdraw:'Rút yêu cầu giao xe', deliver:'Đồng ý giao xe', decline:'Từ chối giao xe',
    start:s.vehicle?'Bàn giao xe':'Nhận phòng', receive:'Đã nhận và thanh toán đúng', dispute:'Báo sai lệch',
    finish:s.vehicle?'Lập biên bản trả xe':'Trả phòng', agree:'Đồng ý biên bản', assess:'Chốt mức khấu trừ',
    repay:'Ghi nhận hoàn bảo đảm', received:'Đã nhận đủ tiền bảo đảm', complain:'Phản ánh chất lượng',
    resolve:'Trả lời và đóng phản ánh', verify:'Đã xác minh đầy đủ', retry:'Yêu cầu thực hiện lại',
  };
  const money = action === 'start' || action === 'repay' || (action === 'finish' && s.security > 0) || action === 'assess';
  const required = !['deliver','withdraw','agree','receive','received'].includes(action);
  const due = s.balance + s.security;
  const back = s.security - s.deduction;
  const limit = action === 'start' ? due : action === 'repay' ? back : action === 'assess' ? s.deduction : s.security;
  const submit = async () => {
    wait(true);
    try {
      const [next] = await call(role,row.id,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:row.version,action,note,amount:Number(amount)})});
      update(next);
    } catch { warn('Chưa ghi nhận. Kiểm tra số tiền, mã giao dịch và tải lại nếu đơn đã thay đổi.'); }
    finally { wait(false); }
  };
  return <section data-use={row.id} className="my-4 min-w-0 space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-slate-900 [overflow-wrap:anywhere]">
    <h3 className="font-bold">Biên bản dịch vụ · SR-{row.id} · {row.name}</h3>
    <p className="font-semibold" role="status">{s.issue ? 'Chờ nhân viên xử lý · ' : ''}{stages[s.stage]}</p>
    {s.delivery && <p>{s.stage==='Delivery'?'Đề xuất':'Giao xe tại'} · {s.delivery}</p>}
    <p>Phí dịch vụ tại chỗ {formatVnd(s.balance)} · Bảo đảm {formatVnd(s.security)} · Tổng thu khi nhận {formatVnd(due)}</p>
    {s.security > 0 && ['Condition','Repay','Refund','Closed','Resolved'].includes(s.stage) &&
      <p>Khấu trừ {formatVnd(s.deduction)} · Hoàn bảo đảm {formatVnd(back)}</p>}
    {s.stage==='Ready' && <p>Đối tác có thể ghi nhận bàn giao từ giờ bắt đầu. Tải lại khi đến giờ.</p>}
    {s.stage==='Closed' && <p>Khách có thể phản ánh trong 7 ngày từ khi quyết toán.</p>}
    {s.entries.map((e,i)=><div key={i} className="border-t border-teal-200 pt-2">
      <small>{formatVietnamDateTime(e.at)} · {actors[e.role as Role]}</small>
      <p>{labels[e.action]} {e.amount>0 && formatVnd(e.amount)} {e.note && ' · '+e.note}</p>
    </div>)}
    <div className="flex flex-wrap gap-2">{row.actions.map(a=><button key={a} data-action={a} disabled={busy}
      type="button" className="rounded-lg bg-teal-900 px-3 py-2 font-semibold text-white"
      onClick={()=>{select(a);describe('');enter('');warn('');}}>{labels[a]}</button>)}
      <button type="button" disabled={busy} className="underline" onClick={reload}>Cập nhật biên bản</button></div>
    {action && <div className="space-y-2 rounded-lg bg-white p-3">
      <strong>{labels[action]}</strong>
      {required && <label className="block">{action==='request'?'Địa chỉ giao xe, không phụ thu. Nếu bị từ chối, nhận tại điểm ban đầu.':
        action==='start'?(s.vehicle?'Biển số, số km, xăng, hiện trạng xe và chứng từ thu':'Phòng, hiện trạng và chứng từ thu'):
        action==='repay'?'Mã giao dịch hoặc biên nhận đã hoàn':
        action==='finish'?'Tình trạng khi trả và căn cứ thiệt hại nếu có khấu trừ':'Lý do, căn cứ hoặc kết luận xử lý'} (5–600 ký tự, tối thiểu 15 khi khấu trừ)
        <textarea className="block w-full rounded border p-2" maxLength={600} value={note} onChange={e=>describe(e.target.value)}/></label>}
      {money && <label className="block">{action==='start'?'Thực thu':action==='repay'?'Đã hoàn':'Khấu trừ tối đa'} {formatVnd(limit)}
        <input type="number" step="0.01" min={0} max={limit} className="block w-full rounded border p-2" value={amount} onChange={e=>enter(e.target.value)}/></label>}
      {error && <p role="alert">{error}</p>}
      <button type="button" data-save className="rounded bg-teal-900 px-3 py-2 text-white disabled:opacity-40"
        disabled={busy || (required && note.trim().length < (['finish','assess'].includes(action) && Number(amount)>0?15:5))
          || (money && (!amount || !Number.isFinite(Number(amount)) || Number(amount)<0 || Number(amount)>limit || (['start','repay'].includes(action) && Number(amount)!==limit)))}
        onClick={submit}>Xác nhận ghi nhận</button>
      <button type="button" className="ml-3" disabled={busy} onClick={()=>select('')}>Đóng</button>
    </div>}
  </section>;
}

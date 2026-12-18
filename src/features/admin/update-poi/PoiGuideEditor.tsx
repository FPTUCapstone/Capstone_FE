'use client';

import { useEffect, useState } from 'react';
import { guideTemplate } from './guideTemplate';

const sections: Record<string, string> = {
  highlights: 'điểm nổi bật', activities: 'hoạt động', bestTimes: 'thời điểm',
  amenities: 'tiện ích', audiences: 'đối tượng', prices: 'chi phí', access: 'chỉ dẫn',
  rules: 'quy định', faq: 'hỏi đáp', photoCredits: 'ghi công ảnh',
};
const fields: Record<string, string[]> = {
  activities: ['title', 'minutes', 'notes'], amenities: ['code', 'state'],
  prices: ['label', 'amountMin', 'amountMax', 'unit', 'validUntil'],
  faq: ['question', 'answer'], photoCredits: ['photoId', 'alt', 'credit', 'license', 'url'],
};
const labels: Record<string, string> = {
  title: 'Hoạt động', minutes: 'Số phút', notes: 'Lưu ý', code: 'Tiện ích', state: 'Trạng thái',
  label: 'Khoản phí', amountMin: 'Từ (đ)', amountMax: 'Đến (đ)', unit: 'Đơn vị', validUntil: 'Hết hạn',
  question: 'Câu hỏi', answer: 'Trả lời', photoId: 'Mã ảnh', alt: 'Mô tả ảnh', credit: 'Tác giả',
  license: 'Giấy phép', url: 'Trang gốc', text: 'Nội dung', publisher: 'Nhà xuất bản nguồn', checkedAtUtc: 'Ngày kiểm tra',
};
const choices: Record<string, Record<string, string>> = {
  code: { parking: 'Đỗ xe', shower: 'Tắm tráng', shade: 'Bóng râm', restroom: 'Nhà vệ sinh', wheelchairAccess: 'Xe lăn' },
  state: { yes: 'Có', no: 'Không', unknown: 'Chưa rõ' },
};
type Values = Record<string, string | number | null>;
type Source = { fieldPath: string; publisher: string; url: string; checkedAtUtc: string; validUntil: string };
type Row = { key: string; values: Values; sources: Source[] };
type Revision = { revisionId: number; payload: Record<string, (string | Values)[]>; evidence: Source[] };
type State = { expectedVersion: string | null; expectedUpdatedAtUtc: string; draft: Revision | null;
  published: Revision | null; history: { revisionId: number; version: number; publishedAtUtc?: string }[] };

function unpack(rev: Revision | null): Row[] {
  if (!rev) return [];
  return Object.keys(sections).flatMap(key => (rev.payload[key] ?? []).map((entry, i) => {
    const path = key + '[' + i + ']';
    return { key, values: typeof entry === 'string' ? { text: entry } : entry,
      sources: rev.evidence.filter(s => s.fieldPath === path || s.fieldPath.startsWith(path + '.'))
        .map(s => ({ ...s, fieldPath: s.fieldPath.slice(path.length) })) };
  }));
}

function pack(rows: Row[]) {
  const blocks: Record<string, (Values | string)[]> = {};
  const evidence: Source[] = [];
  for (const { key, values, sources } of rows) {
    const list = blocks[key] ??= [];
    const path = key + '[' + list.length + ']';
    list.push(fields[key] ? values : String(values.text ?? ''));
    for (const source of sources) evidence.push({ ...source, fieldPath: path + source.fieldPath });
  }
  return { payload: { schemaVersion: 1, ...blocks }, evidence };
}

function sameInstant(a: string, b: string) {
  // SQL datetimeoffset(7) has four fractional digits beyond JS millisecond precision.
  const fraction = (s: string) => (s.match(/\.(\d+)/)?.[1] ?? '').padEnd(7, '0');
  return Date.parse(a) === Date.parse(b) && fraction(a) === fraction(b);
}

function describe(row: Row) {
  return [sections[row.key], ...Object.entries(row.values).filter(([, v]) => v != null)
    .map(([k, v]) => (labels[k] ?? k) + ' · ' + (choices[k]?.[String(v)] ?? v)),
    ...row.sources.map(s => s.publisher + ' · ' + s.url + ' · ' + s.validUntil)].join(' — ');
}

export function PoiGuideEditor({ id, category, admin, masterVersion }: {
  id: string; category: string; admin: boolean; masterVersion?: string;
}) {
  const [state, setState] = useState<State>();
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const url = '/api/admin/pois/' + id + '/guide';
  const button = 'min-h-11 rounded-xl border border-brand-border px-3 text-sm font-bold text-primary';
  const input = 'mt-1 min-h-11 w-full rounded-lg border border-brand-border bg-white px-3 text-sm';
  function change(next: Row[]) { setRows(next); setDirty(true); setMessage(''); }
  function update(i: number, row: Row) { change(rows.map((r, index) => index === i ? row : r)); }

  async function send(method: 'GET' | 'PUT' | 'POST', suffix = '') {
    if (busy) return;
    if (method === 'POST' && (!admin || dirty || !window.confirm('Xác nhận nội dung và nguồn đã được kiểm tra để công khai?'))) return;
    if (method === 'GET' && dirty && !window.confirm('Bỏ thay đổi đang nhập để tải lại?')) return;
    setMessage('');
    setBusy(true);
    try {
      const response = await fetch(url + suffix, {
        method, cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify({
          expectedUpdatedAtUtc: state?.expectedUpdatedAtUtc, expectedVersion: state?.expectedVersion,
          ...(method === 'PUT' ? pack(rows) : {}),
        }),
      });
      if (!response.ok) {
        setMessage(response.status === 409 ? 'Dữ liệu đã thay đổi. Bản nhập vẫn còn, hãy đối chiếu trước khi tải lại.'
          : response.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
          : response.status === 400 ? 'Kiểm tra nội dung, ngày hiệu lực và nguồn HTTPS cho từng ý.'
          : 'Không thể xử lý hướng dẫn. Hãy thử lại.');
        return;
      }
      const next: State = await response.json();
      if (!Array.isArray(next.history) || !next.expectedUpdatedAtUtc) throw new Error();
      setRows(unpack(next.draft ?? next.published));
      setState(next);
      setDirty(false);
      if (method !== 'GET') setMessage(method === 'PUT' ? 'Đã lưu bản nháp.' : 'Đã cập nhật bản công khai.');
    } catch { setMessage('Không thể xử lý hướng dẫn. Hãy thử lại.'); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const [suggested, prompt] = guideTemplate(category) ?? ['highlights', 'Kiểm tra nguồn từng ý trước khi duyệt.'];
  return <section id="guide" className="mt-6 rounded-2xl border border-brand-border bg-white p-5">
    <button type="button" className="min-h-11 text-xl font-bold text-primary" disabled={busy}
      onClick={() => send('GET')}>Hướng dẫn tham quan</button>
    <p className="text-sm">{category} · {state ? 'Lưu riêng với thông tin địa điểm.' : 'Mở để biên tập và xem lịch sử.'}</p>
    {message && <p role="status" className="my-3 font-semibold">{message}</p>}
    {state && <fieldset disabled={busy} className="mt-4 min-w-0 space-y-4">
      <p className="rounded-xl bg-brand-lightTeal p-3 text-sm">{prompt}</p>
      {masterVersion && !sameInstant(masterVersion, state.expectedUpdatedAtUtc) &&
        <div role="alert">
          <p>Thông tin địa điểm đã thay đổi. Hãy đối chiếu nội dung trước khi lưu.</p>
          {Date.parse(masterVersion) >= Date.parse(state.expectedUpdatedAtUtc) &&
            <button type="button" className={button}
              onClick={() => setState({ ...state, expectedUpdatedAtUtc: masterVersion })}>
              Dùng phiên bản địa điểm mới và giữ bản nhập
            </button>}
        </div>}
      <div className="flex flex-wrap gap-2">
        {Object.keys(sections).sort((a,b) => Number(b === suggested) - Number(a === suggested)).map(key =>
          <button type="button" key={key} className={button} onClick={() => change([...rows, {
            key, values: key === 'prices' ? { currency: 'VND' } : {}, sources: [],
          }])}>Thêm {sections[key]}</button>)}
      </div>
      {rows.map((row, i) => <div key={i} className="rounded-xl bg-brand-surface p-4">
        <h3 className="font-bold capitalize">{sections[row.key]} {i + 1}</h3>
        <div className="grid gap-3 sm:grid-cols-2">{(fields[row.key] ?? ['text']).map(k => {
          const numeric = ['minutes','amountMin','amountMax','photoId'].includes(k);
          function edit(raw: string) {
            const value = !raw ? null : numeric ? Number(raw) : k === 'validUntil' ? new Date(raw).toISOString() : raw;
            update(i, { ...row, values: { ...row.values, [k]: value } });
          }
          const value = String(row.values[k] ?? '');
          return <label key={k} className="text-sm">{labels[k]} {i+1}
            {choices[k] ? <select className={input} value={value} onChange={e => edit(e.target.value)}>
              <option value="">Chọn</option>{Object.entries(choices[k]).map(([v,label]) => <option key={v} value={v}>{label}</option>)}
            </select> : <input className={input} type={numeric ? 'number' : k === 'validUntil' ? 'date' : 'text'}
              value={k === 'validUntil' ? value.slice(0,10) : value} onChange={e => edit(e.target.value)} />}
          </label>;
        })}</div>
        {row.sources.map((s,j) => <fieldset key={j} className="my-3 grid gap-2 sm:grid-cols-2">
          <legend>Nguồn {j+1} {s.fieldPath}</legend>
          {(['url','publisher','checkedAtUtc','validUntil'] as const).map(k => {
            const date = k === 'checkedAtUtc' || k === 'validUntil';
            return <label key={k} className="text-sm">{labels[k]}
              <input className={input} type={date ? 'date' : k === 'url' ? 'url' : 'text'}
                value={date ? s[k].slice(0,10) : s[k]} onChange={e => {
                  const raw = e.target.value;
                  const value = date && raw ? new Date(raw).toISOString() : raw;
                  update(i, { ...row, sources: row.sources.map((a,b) => b === j ? { ...s, [k]: value } : a) });
                }} />
            </label>;
          })}
          <button type="button" className={button} onClick={() => update(i, { ...row, sources: row.sources.filter((_, n) => n !== j) })}>Bỏ nguồn</button>
        </fieldset>)}
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" className={button} onClick={() => update(i, { ...row, sources: [...row.sources,
            { fieldPath: '', url: '', publisher: '', checkedAtUtc: '', validUntil: '' }] })}>Thêm nguồn</button>
          <button type="button" className={button} onClick={() => change(rows.filter((_, j) => j !== i))}>Bỏ mục</button>
        </div>
      </div>)}
      <details className="break-words"><summary className="cursor-pointer font-bold">Xem trước và so sánh</summary>
        <div className="grid gap-3 sm:grid-cols-2">{[unpack(state.published),rows].map((list,i) =>
          <div key={i}><h3 className="font-bold">{i ? 'Đang soạn' : 'Đang công khai'}</h3>
            {list.map((r,j) => <p key={j} className="my-2 text-sm">{describe(r)}</p>)}</div>)}</div>
      </details>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!dirty} onClick={() => send('PUT')}>Lưu bản nháp</button>
        <button className={button} onClick={() => send('GET')}>Tải lại</button>
        {admin && state.draft && <button className={button} disabled={dirty}
          onClick={() => send('POST', '/' + state.draft?.revisionId + '/publish')}>Xuất bản</button>}
      </div>
      {state.history.map(h => <div key={h.revisionId}>Phiên bản {h.version} · {h.publishedAtUtc ? 'Đã xuất bản' : 'Bản nháp'}
        {admin && h.publishedAtUtc && state.published?.revisionId !== h.revisionId &&
          <button className={button} disabled={dirty} onClick={() => send('POST', '/' + h.revisionId + '/restore')}>Khôi phục</button>}
      </div>)}
    </fieldset>}
  </section>;
}

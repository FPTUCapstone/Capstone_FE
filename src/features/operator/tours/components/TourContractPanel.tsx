'use client';

import { useEffect, useState, type FormEvent } from 'react';

type Version = { versionId: string; fileName: string; publishedAt: string; isCurrent: boolean };
const url = '/api/operator/traveler-contract';
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

function contractError(status: number, fallback: string) {
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 403) return 'Tài khoản của bạn chưa có quyền quản lý hợp đồng.';
  if (status === 413) return 'Tệp PDF vượt quá giới hạn 5 MB.';
  if (status === 400 || status === 422) return 'Tệp PDF không hợp lệ. Vui lòng kiểm tra lại tệp.';
  return fallback;
}

export function TourContractPanel() {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${url}/versions`, { signal: controller.signal });
        if (!response.ok) throw new Error(contractError(response.status, 'Không tải được danh sách.'));
        const items: Version[] = await response.json();
        if (!controller.signal.aborted) setVersions(items);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'Không tải được danh sách.');
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  function refresh() {
    setLoadError('');
    setVersions(null);
    setRevision((value) => value + 1);
  }

  async function activate(versionId: string) {
    if (!confirm('Công bố lại hợp đồng này cho tất cả tour?')) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`${url}/versions/${encodeURIComponent(versionId)}/activate`, { method: 'POST' });
      if (!response.ok) throw new Error(contractError(response.status, 'Không thể công bố lại hợp đồng.'));
      setMessage('Đã công bố lại hợp đồng thành công.');
      refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể công bố lại hợp đồng.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(versionId: string) {
    if (!confirm('Xóa hợp đồng này? Thao tác không thể hoàn tác.')) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`${url}/versions/${encodeURIComponent(versionId)}`, { method: 'DELETE' });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        if (body?.errorCode === 'CANNOT_DELETE_CURRENT') throw new Error('Không thể xóa hợp đồng đang áp dụng.');
        throw new Error(contractError(response.status, 'Không thể xóa hợp đồng.'));
      }
      setMessage('Đã xóa hợp đồng.');
      refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể xóa hợp đồng.');
    } finally {
      setBusy(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get('file');
    if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) {
      setMessage('Chọn một tệp PDF tối đa 5 MB.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(url, { method: 'PUT', body });
      if (!response.ok) throw new Error(contractError(response.status, 'Không tải lên được hợp đồng.'));
      form.reset();
      setMessage('Đã công bố hợp đồng cho tất cả tour của bạn.');
      refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không tải lên được hợp đồng.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 text-[#172B2A]">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight">Hợp đồng với khách hàng</h1>
        <p className="mt-1 text-sm text-slate-600">Phiên bản mới nhất được áp dụng cho các đơn mới của tất cả tour.</p>
      </header>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold">Công bố hợp đồng</h2>
        <form onSubmit={upload} noValidate className="mt-3 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-medium">
            Tệp PDF (tối đa 5 MB)
            <input name="file" type="file" accept="application/pdf,.pdf" required disabled={busy}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#E6EFEB] file:px-3 file:py-1 file:font-semibold file:text-[#103B39]" />
          </label>
          <button disabled={busy} className="rounded-xl bg-[#103B39] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? 'Đang công bố…' : 'Công bố PDF'}
          </button>
        </form>
        {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 className="border-b border-slate-200 px-5 py-4 font-bold">Danh sách hợp đồng</h2>
        {loadError ? (
          <div role="alert" className="p-5 text-sm">{loadError} <button onClick={refresh} className="font-semibold underline">Thử lại</button></div>
        ) : !versions ? (
          <p role="status" className="p-5 text-sm text-slate-600">Đang tải hợp đồng…</p>
        ) : versions.length === 0 ? (
          <p className="p-5 text-sm text-slate-600">Chưa có hợp đồng được công bố.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-sm">
              <thead className="bg-[#F5F4EF] text-slate-600">
                <tr>
                  {['Tệp hợp đồng', 'Ngày công bố', 'Trạng thái', 'Thao tác'].map((label) => (
                    <th key={label} scope="col" className="px-5 py-3 font-semibold">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {versions.map((item) => (
                  <tr key={item.versionId}>
                    <td className="break-all px-5 py-4 font-medium">{item.fileName}</td>
                    <td className="whitespace-nowrap px-5 py-4">{dateFormat.format(new Date(item.publishedAt))}</td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.isCurrent ? 'bg-[#E6EFEB] text-[#103B39]' : 'bg-slate-100 text-slate-600'}`}>
                        {item.isCurrent ? 'Đang áp dụng' : 'Đã thay thế'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span className="inline-flex items-center gap-3">
                        <a href={`${url}/versions/${encodeURIComponent(item.versionId)}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#103B39] underline">Xem PDF</a>
                        {!item.isCurrent && (
                          <>
                            <button disabled={busy} onClick={() => activate(item.versionId)} className="font-semibold text-[#103B39] underline disabled:opacity-50">Công bố lại</button>
                            <button disabled={busy} onClick={() => remove(item.versionId)} className="font-semibold text-red-600 underline disabled:opacity-50">Xóa</button>
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

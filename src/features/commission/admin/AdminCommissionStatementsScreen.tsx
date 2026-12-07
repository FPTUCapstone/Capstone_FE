"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  commissionDate, commissionMoney, commissionPeriod, commissionStatus, commissionStatusClass,
  readCommissionResponse, readStatementPage, type CommissionPage,
} from '../operator/commission';

type IssueState = "idle" | "open" | "submitting";
type ListState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; data: CommissionPage };

const emptyFilters = { tourOperatorName: "", period: "", status: "" };
const statementStatuses = ["Issued", "PaymentReported", "Paid", "Overdue", "Cancelled"];
const pageSize = 20;
const fieldClass = "mt-1 min-h-11 w-full rounded-xl border border-brand-border bg-brand-card px-3 text-sm";

export function AdminCommissionStatementsScreen({ canIssue = true }: { canIssue?: boolean }) {
  const [listState, setListState] = useState<ListState>({ phase: "loading" });
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [pageNumber, setPageNumber] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [issueState, setIssueState] = useState<IssueState>("idle");
  const [toUserId, setToUserId] = useState("");
  const [period, setPeriod] = useState("");
  const [issueError, setIssueError] = useState<string | null>(null);
  const toUserIdRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    const query = new URLSearchParams({ pageNumber: String(pageNumber), pageSize: String(pageSize) });
    for (const [key, value] of Object.entries(filters)) {
      if (value.trim()) query.set(key, value.trim());
    }

    async function load() {
      setListState({ phase: "loading" });
      try {
        const res = await fetch(`/api/v1/admin/commission-statements?${query}`, {
          cache: "no-store", signal: abort.signal,
        });
        const data = readStatementPage(await readCommissionResponse(res));
        if (!abort.signal.aborted) setListState({ phase: "ready", data });
      } catch (error) {
        if (!abort.signal.aborted) {
          setListState({ phase: "error", message: error instanceof Error ? error.message : "Không tải được bảng kê hoa hồng." });
        }
      }
    }

    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [filters, pageNumber, refresh]);

  const reload = () => setRefresh((value) => value + 1);

  async function issueStatement() {
    const uid = Number(toUserId.trim());
    if (!Number.isSafeInteger(uid) || uid <= 0) {
      setIssueError("Vui lòng nhập mã đơn vị điều hành tour hợp lệ.");
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(period.trim())) {
      setIssueError("Vui lòng nhập kỳ theo định dạng YYYY-MM.");
      return;
    }
    setIssueState("submitting");
    setIssueError(null);
    try {
      const res = await fetch("/api/v1/admin/commission-statements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ tourOperatorUserId: uid, period: period.trim() }),
      });
      if (!res.ok) {
        const err: unknown = await res.json().catch(() => null);
        const msg =
          err && typeof err === "object" && "title" in err
            ? String((err as { title: unknown }).title)
            : "Không thể phát hành bảng kê.";
        setIssueError(msg);
        setIssueState("open");
        return;
      }
      setIssueState("idle");
      setToUserId("");
      setPeriod("");
      setPageNumber(1);
      reload();
    } catch {
      setIssueError("Lỗi kết nối. Vui lòng thử lại.");
      setIssueState("open");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#1C2928]">Đối soát hoa hồng đơn vị điều hành tour</h1>
        <div className="flex gap-2">
          <button type="button" onClick={reload}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">
            Làm mới
          </button>
          {canIssue ? <button type="button"
            onClick={() => { setIssueState("open"); setTimeout(() => toUserIdRef.current?.focus(), 50); }}
            className="rounded-xl bg-[#174B4A] px-3 py-1.5 text-sm font-bold text-white">
            Phát hành bảng kê
          </button> : null}
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setPageNumber(1);
          setFilters(draft);
          reload();
        }}
        className="grid gap-3 rounded-2xl border border-brand-border bg-brand-card p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
      >
        <label className="text-sm font-semibold">
          Tên đơn vị điều hành tour
          <input type="search" maxLength={200} placeholder="Ví dụ Đà Nẵng Discovery"
            value={draft.tourOperatorName} className={fieldClass}
            onChange={(event) => setDraft({ ...draft, tourOperatorName: event.target.value })} />
        </label>
        <label className="text-sm font-semibold">
          Kỳ đối soát
          <input type="month" value={draft.period} className={fieldClass}
            onChange={(event) => setDraft({ ...draft, period: event.target.value })} />
        </label>
        <label className="text-sm font-semibold">
          Trạng thái thanh toán
          <select value={draft.status} className={fieldClass}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
            <option value="">Tất cả trạng thái</option>
            {statementStatuses.map((status) => <option key={status} value={status}>{commissionStatus(status)}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="min-h-11 rounded-xl bg-brand-teal px-4 text-sm font-bold text-white">Tìm kiếm</button>
          <button type="button" className="min-h-11 rounded-xl border border-brand-border px-3 text-sm"
            onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); setPageNumber(1); reload(); }}>
            Xóa bộ lọc
          </button>
        </div>
      </form>

      {/* Issue form */}
      {(issueState === "open" || issueState === "submitting") && (
        <div className="rounded-xl border border-slate-200 p-4 space-y-3 text-sm">
          <p className="font-semibold">Phát hành bảng kê hoa hồng</p>
          <label className="block">
            <span className="text-xs text-slate-500">Mã đơn vị điều hành tour</span>
            <input ref={toUserIdRef} type="number" value={toUserId}
              onChange={(e) => setToUserId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#174B4A]"
              placeholder="12345" />
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">Kỳ đối soát (YYYY-MM)</span>
            <input type="text" value={period} onChange={(e) => setPeriod(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#174B4A]"
              placeholder="2026-11" maxLength={7} />
          </label>
          {issueError && (
            <p className="text-xs text-rose-700">{issueError}</p>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={issueState === "submitting"}
              onClick={() => void issueStatement()}
              className="rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              {issueState === "submitting" ? "Đang phát hành…" : "Phát hành"}
            </button>
            <button type="button"
              onClick={() => { setIssueState("idle"); setIssueError(null); }}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-600">
              Hủy
            </button>
          </div>
        </div>
      )}

      {listState.phase === "loading" && (
        <p className="py-10 text-center text-sm text-slate-500">Đang tải bảng kê…</p>
      )}
      {listState.phase === "error" && (
        <div className="py-10 text-center">
          <p className="text-sm text-rose-700">{listState.message}</p>
          <button type="button" onClick={reload}
            className="mt-3 rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white">
            Thử lại
          </button>
        </div>
      )}
      {listState.phase === "ready" && (
        <>
        {listState.data.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">Không có bảng kê phù hợp với bộ lọc.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-card">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Kỳ đối soát</th>
                  <th className="px-4 py-3 text-left">Đơn vị điều hành tour</th>
                  <th className="px-4 py-3 text-right">Hoa hồng</th>
                  <th className="px-4 py-3 text-left">Trạng thái</th>
                  <th className="px-4 py-3 text-left">Ngày phát hành</th>
                  <th className="px-4 py-3 text-left">Hạn thanh toán</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listState.data.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono">{commissionPeriod(row.period)}</td>
                    <td className="px-4 py-3">{row.tourOperatorName || `TO #${row.tourOperatorUserId ?? '—'}`}</td>
                    <td className="px-4 py-3 text-right font-semibold">{commissionMoney(row.commissionAmountVnd)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${commissionStatusClass(row.status)}`}>
                        {row.commissionAmountVnd === 0 ? 'Không cần thanh toán' : commissionStatus(row.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{commissionDate(row.issuedAtUtc)}</td>
                    <td className="px-4 py-3">{row.commissionAmountVnd === 0 ? '—' : commissionDate(row.dueAtUtc)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/admin/commission-statements/${row.id}`}
                        className="text-[#174B4A] font-semibold hover:underline">
                        Xem chi tiết
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {listState.data.totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{listState.data.totalCount} bảng kê · Trang {listState.data.pageNumber}/{Math.ceil(listState.data.totalCount / listState.data.pageSize)}</span>
            <div className="flex gap-2">
              <button type="button" className="rounded-lg border border-brand-border px-3 py-2 disabled:opacity-50"
                disabled={pageNumber <= 1} onClick={() => setPageNumber((page) => page - 1)}>Trang trước</button>
              <button type="button" className="rounded-lg border border-brand-border px-3 py-2 disabled:opacity-50"
                disabled={pageNumber * listState.data.pageSize >= listState.data.totalCount}
                onClick={() => setPageNumber((page) => page + 1)}>Trang sau</button>
            </div>
          </div>
        )}
        </>
      )}
    </div>
  );
}

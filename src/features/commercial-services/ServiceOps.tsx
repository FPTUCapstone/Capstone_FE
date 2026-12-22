'use client';

import { ReturnTerms, type LatePolicy } from './ReturnTerms';
import { useEffect, useRef, useState } from 'react';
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
type Row = { lateFeePreview?: number; startsAt?: string | null; endsAt?: string | null; id: number; name: string; version: string; state: UseState; actions: string[]; status?: string;
  totalPrice?: number; amountPaid?: number; refundAmount?: number; refundSettled?: number };
type Role = 'traveler' | 'provider' | 'admin';

const actors: Record<string, string> = { traveler: 'Khách', provider: 'Đối tác', admin: 'Nhân viên', system: 'TripMate' };
const stages: Record<string, string> = {
  Correct: 'Đối tác cần sửa biên bản thu tiền', Ready: 'Chờ bàn giao', Delivery: 'Chờ duyệt giao xe', Receipt: 'Chờ khách xác nhận bàn giao và tiền đã thu',
  Active: 'Đang sử dụng', Condition: 'Chờ khách duyệt biên bản trả', Repay: 'Đối tác cần hoàn tiền bảo đảm',
  Refund: 'Chờ khách xác nhận tiền hoàn', Closed: 'Đã quyết toán', Resolved: 'Đã xử lý phản ánh', NoShow: 'Đã ghi nhận khách không đến',
  Overturned: 'Ghi nhận vắng mặt đã bị hủy', Payment: 'Chờ thanh toán phần còn lại tại chỗ',
};
const restaurantStages: Record<string, string> = {
  Ready: 'Chờ khách đến nhận bàn', Seated: 'Khách đã nhận bàn', Bill: 'Chờ khách xác nhận hóa đơn',
  Closed: 'Đã thanh toán theo hóa đơn', NoShow: 'Đã ghi nhận khách không đến', Resolved: 'Đã xử lý phản ánh',
};
const issues: Record<string, string> = { Seating: 'Báo không được nhận bàn', Bill: 'Hóa đơn bị phản đối', Quality: 'Phản ánh chất lượng',
  Payment: 'Đối chiếu thanh toán', NoShow: 'Khách phản đối ghi nhận vắng mặt', Overdue: 'Biên bản quá hạn', Condition: 'Biên bản trả bị phản đối',
  Receipt: 'Biên bản bàn giao bị phản đối', Refund: 'Khách báo chưa nhận đủ tiền hoàn', Repay: 'Khách báo chưa được hoàn bảo đảm' };
const kinds: Record<BillLine['kind'], string> = { item: 'Món / dịch vụ', surcharge: 'Phụ thu', discount: 'Giảm giá', damage: 'Bồi thường' };
const DANGER_ACTIONS = new Set(['dispute', 'unserved', 'noshow', 'unpaid', 'decline', 'escalate', 'contest', 'complain', 'overturn']);
const SECONDARY_ACTIONS = new Set(['withdraw', 'retry']);

const INPUT_CLASS =
  'mt-1 block min-h-11 w-full rounded-xl border border-[#BFC9C3] bg-white px-3 py-2 text-sm text-[#1C2928] transition focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15';
const VND_INPUT_CLASS =
  'block min-h-11 w-full rounded-xl border border-[#BFC9C3] bg-white px-3 py-2 text-sm text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15';
const BTN_PRIMARY =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 disabled:cursor-not-allowed disabled:opacity-40';
const BTN_SECONDARY =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#F7F5EF] hover:text-[#174B4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30 disabled:cursor-not-allowed disabled:opacity-40';
const BTN_DANGER_OUTLINE =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-2 text-xs font-bold text-[#991B1B] transition hover:bg-[#FDECEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E02D4D]/30 disabled:cursor-not-allowed disabled:opacity-40';

const lineTotal = (line: BillLine) => Math.round(line.quantity * line.unitPrice * 100) / 100 * (line.kind === 'discount' ? -1 : 1);
const call = (role: Role, id?: number, init?: RequestInit) => {
  const path = '/' + role + '/service-ops' + (id ? '/' + id : '');
  return role === 'traveler' ? commercialServiceRequest<Row[]>(path, init) : workflowRequest('/api' + path, init) as Promise<Row[]>;
};

export const opsError = (err: unknown, fallback: string) =>
  err instanceof WorkflowError ? err.title ?? err.message : err instanceof CommercialServiceApiError ? err.message : fallback;

function formatVietnamDateOnly(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

type StepStatus = 'done' | 'current' | 'issue' | 'todo';

function getRecordSteps(s: UseState): { label: string; status: StepStatus }[] | null {
  if (s.stage === 'NoShow' || s.stage === 'Overturned') return null;

  if (s.restaurant) {
    const labels = ['Nhận bàn', 'Đang dùng bữa', 'Xác nhận hóa đơn', 'Hoàn tất'];
    const currentIndex =
      s.stage === 'Ready' ? 0
        : s.stage === 'Seated' ? 1
        : s.stage === 'Bill' || s.stage === 'Payment' ? 2
        : 3;
    const allDone = (s.stage === 'Closed' || s.stage === 'Resolved') && !s.issue;
    return labels.map((label, index) => ({
      label,
      status: allDone ? 'done'
        : index < currentIndex ? 'done'
        : index === currentIndex ? (s.issue ? 'issue' : 'current')
        : 'todo',
    }));
  }

  const hasSecurity = s.security > 0;
  const labels = s.vehicle
    ? hasSecurity
      ? ['Bàn giao xe', 'Đang thuê', 'Trả xe', 'Trả tiền bảo đảm', 'Hoàn tất']
      : ['Bàn giao xe', 'Đang thuê', 'Trả xe', 'Hoàn tất']
    : hasSecurity
      ? ['Nhận phòng', 'Đang lưu trú', 'Trả phòng', 'Trả tiền bảo đảm', 'Hoàn tất']
      : ['Nhận phòng', 'Đang lưu trú', 'Trả phòng', 'Hoàn tất'];

  const currentIndex =
    s.stage === 'Ready' || s.stage === 'Delivery' || s.stage === 'Correct' || s.stage === 'Receipt' ? 0
      : s.stage === 'Active' ? 1
      : s.stage === 'Condition' || s.stage === 'Payment' ? 2
      : (s.stage === 'Repay' || s.stage === 'Refund') && hasSecurity ? 3
      : labels.length - 1;
  const allDone = (s.stage === 'Closed' || s.stage === 'Resolved') && !s.issue;

  return labels.map((label, index) => ({
    label,
    status: allDone ? 'done'
      : index < currentIndex ? 'done'
      : index === currentIndex ? (s.issue ? 'issue' : 'current')
      : 'todo',
  }));
}

function getNextStepGuidance(row: Row, role: Role): string | null {
  const s = row.state;
  const restaurant = !!s.restaurant;
  const stay = !s.vehicle && !restaurant;
  const due = s.due ?? 0;

  if (s.issue) {
    return role === 'admin'
      ? 'Vụ việc đang chờ nhân viên TripMate đối soát chứng từ và chọn hướng xử lý bên dưới.'
      : 'Biên bản đang được nhân viên TripMate đối soát. Bạn không cần thao tác thêm cho đến khi có kết luận.';
  }

  switch (s.stage) {
    case 'Ready': {
      if (restaurant) {
        return 'Nhà hàng ghi nhận khách đến từ 60 phút trước giờ hẹn nếu còn bàn. Bàn được giữ 15 phút sau giờ hẹn; sau đó nhà hàng mới được ghi nhận khách không đến.';
      }
      const startDateTime = row.startsAt ? formatVietnamDateTime(row.startsAt) : null;
      const startDateOnly = formatVietnamDateOnly(row.startsAt);
      if (stay) {
        if (role === 'provider') {
          if (row.actions.includes('start')) {
            return 'Đã đến ngày nhận phòng — bấm Nhận phòng khi bàn giao phòng và thu tiền tại quầy.';
          }
          return startDateOnly
            ? `Chưa đến ngày nhận phòng (dự kiến ${startDateTime}). Đối tác có thể ghi nhận Nhận phòng từ 00:00 ngày ${startDateOnly}.`
            : 'Đối tác có thể ghi nhận nhận phòng từ 00:00 ngày nhận phòng. Bấm Tải lại trạng thái khi đến ngày.';
        }
        if (role === 'traveler') {
          if (row.actions.includes('unserved')) {
            return 'Nếu đã đến nơi nhưng không được nhận phòng, hãy bấm Báo không được nhận phòng để TripMate hỗ trợ.';
          }
          return startDateTime
            ? `Đơn đã xác nhận — bạn chưa cần thao tác gì thêm lúc này. Từ ngày nhận phòng (dự kiến ${startDateTime}), đối tác sẽ ghi nhận bàn giao để bạn xác nhận.`
            : 'Đơn đã xác nhận — bạn chưa cần thao tác gì thêm lúc này cho đến khi nhận phòng.';
        }
        return 'Đối tác có thể ghi nhận nhận phòng từ ngày nhận phòng.';
      }
      // Vehicle
      if (role === 'provider') {
        if (row.actions.includes('start')) {
          return 'Đã đến giờ bàn giao — bấm Bàn giao xe khi giao xe và thu tiền tại chỗ.';
        }
        return startDateTime
          ? `Chưa đến giờ nhận xe (${startDateTime}). Đối tác có thể ghi nhận Bàn giao xe từ giờ bắt đầu.`
          : 'Đối tác có thể ghi nhận bàn giao xe từ giờ bắt đầu. Bấm Tải lại trạng thái khi đến giờ.';
      }
      if (role === 'traveler') {
        if (row.actions.includes('unserved')) {
          return 'Nếu đã đến điểm hẹn nhưng chưa được giao xe, hãy bấm Báo chưa được giao xe để TripMate hỗ trợ.';
        }
        return startDateTime
          ? `Đơn đã xác nhận — bạn chưa cần thao tác gì thêm lúc này. Đến giờ nhận xe (${startDateTime}), đối tác sẽ ghi nhận bàn giao để bạn xác nhận.`
          : 'Đơn đã xác nhận — bạn chưa cần thao tác gì thêm lúc này cho đến giờ nhận xe.';
      }
      return 'Đối tác có thể ghi nhận bàn giao xe từ giờ bắt đầu.';
    }
    case 'Delivery':
      return role === 'provider'
        ? 'Du khách đề nghị giao xe tận nơi miễn phí — hãy chọn Đồng ý giao xe hoặc Từ chối giao xe.'
        : 'Đang chờ đối tác phản hồi yêu cầu giao xe. Nếu đổi ý, bạn có thể rút yêu cầu.';
    case 'Correct':
      return role === 'provider'
        ? 'Nhân viên TripMate yêu cầu lập lại biên bản bàn giao và số tiền thu — bấm nút bên dưới để cập nhật.'
        : 'Đang chờ đối tác chỉnh sửa và gửi lại biên bản bàn giao.';
    case 'Receipt':
      return role === 'traveler'
        ? 'Đối tác đã ghi nhận bàn giao — hãy kiểm tra số tiền đã thu và bấm Đã nhận và thanh toán đúng (hoặc Báo sai lệch).'
        : 'Đã ghi nhận bàn giao — đang chờ du khách xác nhận trên TripMate.';
    case 'Active':
      return role === 'provider'
        ? (stay
            ? 'Khách đang lưu trú — khi khách trả phòng, bấm Trả phòng để lập biên bản đối chiếu (phụ thu có thể bằng 0).'
            : 'Khách đang thuê xe — khi khách trả xe, bấm Lập biên bản trả xe.')
        : (stay
            ? 'Bạn đang trong thời gian lưu trú. Khi trả phòng, đối tác sẽ lập biên bản để bạn kiểm tra.'
            : 'Bạn đang trong thời gian thuê xe. Khi trả xe, đối tác sẽ lập biên bản để bạn kiểm tra.');
    case 'Seated':
      return role === 'provider'
        ? 'Khách đang dùng bữa — khi kết thúc, bấm Lập hóa đơn thực tế để gửi bảng kê cho khách.'
        : 'Nhà hàng đã ghi nhận bạn nhận bàn. Khi dùng bữa xong, nhà hàng sẽ gửi hóa đơn thực tế để bạn xác nhận.';
    case 'Bill':
      return 'Kiểm tra bảng kê. Khoản đã trả trước trên TripMate được trừ một lần; nếu đã trả thừa, nhà hàng phải hoàn phần chênh lệch.';
    case 'Condition':
      return role === 'traveler'
        ? 'Đối tác đã lập biên bản trả — hãy kiểm tra bảng kê/khấu trừ và chọn Đồng ý biên bản hoặc Báo sai lệch.'
        : 'Đã gửi biên bản trả — đang chờ du khách kiểm tra và xác nhận.';
    case 'Payment':
      return `Đồng ý số tiền chưa phải xác nhận đã thu. Đơn chỉ hoàn tất khi đối tác xác nhận đã nhận ${formatVnd(due)} hoặc nhân viên kết luận có chứng từ.`;
    case 'Repay':
      return role === 'provider'
        ? `Vui lòng hoàn ${formatVnd(s.security - s.deduction)} tiền bảo đảm cho khách, sau đó bấm Ghi nhận hoàn bảo đảm kèm mã giao dịch.`
        : `Đang chờ đối tác hoàn ${formatVnd(s.security - s.deduction)} tiền bảo đảm và cập nhật mã giao dịch.`;
    case 'Refund':
      return role === 'traveler'
        ? `Đối tác báo đã hoàn ${formatVnd(s.security - s.deduction)} tiền bảo đảm — hãy kiểm tra tài khoản và bấm Đã nhận đủ tiền bảo đảm để hoàn tất đơn.`
        : 'Đã ghi nhận hoàn bảo đảm — đang chờ du khách xác nhận đã nhận tiền để đóng đơn.';
    case 'Closed':
      return 'Biên bản đã quyết toán và đơn dịch vụ đã hoàn tất. Khách có thể phản ánh trong 7 ngày từ khi quyết toán.';
    case 'Resolved':
      return 'Phản ánh đã được nhân viên TripMate xử lý và đóng.';
    case 'NoShow':
      return row.actions.includes('contest')
        ? 'Nếu bạn đã đến hoặc đối tác ghi nhầm, hãy phản đối trong 7 ngày. Nhân viên TripMate sẽ xem căn cứ của hai bên.'
        : null;
    default:
      return null;
  }
}

export function ServiceOps({
  role,
  id,
  onState,
  onChange,
  onReload,
  refreshSignal = 0,
}: {
  onChange?: (row: Row) => void;
  onReload?: () => void;
  refreshSignal?: number | string;
  role: Role;
  id?: number;
  onState?: (s: UseState) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [revision, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [warning, setWarning] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    const query = role === 'admin' && !id && (page > 1 || search) ? '?' + new URLSearchParams({ page: String(page), ...(search ? { q: search } : {}) }) : '';
    (role === 'admin' && !id ? workflowRequest('/api/admin/service-ops' + query) as Promise<Row[]> : call(role, id))
      .then((data) => {
        if (!alive) return;
        hasLoadedRef.current = true;
        setRows(data.filter(row => row.state));
        if (data[0]?.state) onState?.(data[0].state);
        fail(false);
        setRefreshing(false);
      })
      .catch(() => {
        if (!alive) return;
        setRefreshing(false);
        if (!hasLoadedRef.current) fail(true);
      });
    return () => { alive = false; };
  }, [role, id, revision, refreshSignal, onState, page, search]);

  if (failed) {
    return (
      <div className="my-4 space-y-2 rounded-xl border border-[#FECDD3] bg-[#FDECEF] p-3 text-xs text-[#991B1B]">
        {warning && <p role="alert" className="font-semibold">{warning}</p>}
        <button type="button" className="font-bold underline" onClick={() => { setWarning(''); refresh(v => v + 1); }}>
          Tải lại biên bản dịch vụ
        </button>
      </div>
    );
  }

  return (
    <>
      {warning && (
        <p role="alert" className="my-2 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
          {warning}
        </p>
      )}
      {role === 'admin' && !id && (
        <div className="my-3 flex flex-wrap items-center gap-3 text-sm">
          <label>
            Tìm mã đơn{' '}
            <input
              aria-label="Tìm mã đơn"
              className="ml-1 rounded-xl border border-[#BFC9C3] bg-white px-3 py-1.5"
              placeholder="SR-123"
              onKeyDown={e => { if (e.key === 'Enter') { setPage(1); setSearch((e.target as HTMLInputElement).value.trim()); } }}
            />
          </label>
          <button type="button" className="underline disabled:opacity-40" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Trang trước</button>
          <span>Trang {page}</span>
          <button type="button" className="underline disabled:opacity-40" disabled={rows.length < 50} onClick={() => setPage(p => p + 1)}>Trang sau</button>
        </div>
      )}
      {role === 'admin' && !id && rows.length === 0 && (
        <p className="text-sm text-[#5B6E69]">Không có vụ việc dịch vụ cần xử lý.</p>
      )}
      {rows.map(row => (
        <UseCard
          key={row.id}
          row={row}
          role={role}
          refreshing={refreshing}
          reload={() => {
            setWarning('');
            setRefreshing(true);
            refresh(v => v + 1);
            onReload?.();
          }}
          onError={msg => { setWarning(msg); refresh(v => v + 1); }}
          update={next => {
            setWarning('');
            if (role === 'admin') refresh(v => v + 1);
            setRows(list => list.flatMap(item => item.id !== next.id ? [item] : role === 'admin' ? [] : [next]));
            onState?.(next.state);
            onChange?.(next);
          }}
        />
      ))}
    </>
  );
}

/** What the traveler has paid, what was collected and what is still owed or owed back, from the server's figures. */
function Money({ row }: { row: Row }) {
  const s = row.state;
  const prepaid = row.amountPaid ?? 0;
  const refund = (row.refundAmount ?? 0) - (row.refundSettled ?? 0);
  const items: [string, number][] = [];
  // No bill line before the restaurant issued one: an empty "0 ₫" total would read as nothing to pay.
  const billed = (s.bill ?? 0) > 0 || ['Bill', 'Payment', 'Closed', 'Resolved'].includes(s.stage);
  if (billed && (s.restaurant || (s.bill ?? 0) > 0)) items.push([s.restaurant ? 'Tổng hóa đơn' : 'Phụ thu khi trả', s.bill ?? 0]);
  if (prepaid > 0) items.push(['Đã trả trước qua TripMate', prepaid]);
  if ((s.collected ?? 0) > 0) items.push(['Đã thu tại chỗ (đối tác xác nhận)', s.collected ?? 0]);
  if ((s.added ?? 0) > 0) items.push(['Phát sinh do thay đổi đơn', s.added ?? 0]);
  if (s.stage === 'Payment' || (s.due ?? 0) > 0) items.push(['Còn phải thanh toán', s.due ?? 0]);
  if ((s.outstanding ?? 0) > 0) items.push(['Kết luận chưa thanh toán', s.outstanding ?? 0]);
  if (refund > 0) items.push(['Đối tác còn phải hoàn', refund]);
  if ((row.refundSettled ?? 0) > 0) items.push(['Đã hoàn', row.refundSettled ?? 0]);
  if (!items.length) return null;
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-xl border border-[#DCE2DD] bg-white p-3 text-xs">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-[#5B6E69]">{label}</dt>
          <dd className="text-right font-mono font-bold text-[#1C2928]">{formatVnd(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Lines({ lines }: { lines: BillLine[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#DCE2DD] bg-white">
      <table className="w-full table-fixed border-collapse text-left text-xs">
        <caption className="sr-only">Bảng kê</caption>
        <thead className="bg-[#F7F5EF] text-[#5B6E69]">
          <tr>
            <th className="p-2.5 font-bold">Khoản</th>
            <th className="w-24 p-2.5 font-bold">Loại</th>
            <th className="w-12 p-2.5 font-bold">SL</th>
            <th className="w-24 p-2.5 text-right font-bold">Đơn giá</th>
            <th className="w-24 p-2.5 text-right font-bold">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr key={i} className="border-t border-[#EDF1EE]">
              <td className="p-2.5 font-medium text-[#1C2928]">{line.name}</td>
              <td className="p-2.5 text-[#5B6E69]">{kinds[line.kind] ?? line.kind}</td>
              <td className="p-2.5">{line.quantity}</td>
              <td className="p-2.5 text-right font-mono">{formatVnd(line.unitPrice)}</td>
              <td className="p-2.5 text-right font-mono font-semibold">{formatVnd(lineTotal(line))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-[#F7F5EF]">
          <tr className="border-t border-[#DCE2DD] font-bold text-[#1C2928]">
            <td className="p-2.5" colSpan={4}>Tổng</td>
            <td className="p-2.5 text-right font-mono text-[#174B4A]">
              {formatVnd(lines.reduce((sum, line) => sum + lineTotal(line), 0))}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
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
  return (
    <fieldset className="space-y-2.5">
      <legend className="text-xs font-bold text-[#1C2928]">Bảng kê (tổng do máy chủ kiểm tra lại)</legend>
      {lines.map((line, i) => {
        const priceValidation = validateLineUnitPrice(line.unitPriceText);
        const priceError = line.unitPriceText.trim() !== '' ? priceValidation.error : null;
        return (
          <div key={i} className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[2fr_1fr_0.6fr_1.2fr_auto]">
            <input aria-label={'Tên khoản ' + (i + 1)} className={INPUT_CLASS} maxLength={120} value={line.name} onChange={e => set(i, { name: e.target.value })} />
            <select aria-label={'Loại khoản ' + (i + 1)} className={INPUT_CLASS} value={line.kind} onChange={e => set(i, { kind: e.target.value as BillLine['kind'] })}>
              {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input aria-label={'Số lượng ' + (i + 1)} type="number" min={1} step={1} className={INPUT_CLASS} value={line.quantity} onChange={e => set(i, { quantity: Number(e.target.value) })} />
            <VndAmountInput
              aria-label={'Đơn giá ' + (i + 1)}
              wrapperClassName="mt-1"
              inputClassName={VND_INPUT_CLASS}
              placeholder="0"
              value={line.unitPriceText}
              error={priceError}
              announceError={false}
              onValueChange={(next) => set(i, { unitPriceText: next })}
            />
            <button type="button" className={`${BTN_DANGER_OUTLINE} mt-1`} onClick={() => onChange(lines.filter((_, j) => j !== i))}>Xóa</button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" className={BTN_SECONDARY} onClick={() => onChange([...lines, { name: '', kind: 'item', quantity: 1, unitPriceText: '0' }])}>
          Thêm khoản
        </button>
        <p className="font-mono text-xs font-extrabold text-[#174B4A]">
          Tổng {formatVnd(computedTotal)}
        </p>
      </div>
    </fieldset>
  );
}

function stageBadgeTone(s: UseState): string {
  if (s.issue) return 'border-[#FECDD3] bg-[#FDECEF] text-[#991B1B]';
  if (s.stage === 'Closed' || s.stage === 'Resolved' || s.stage === 'Overturned') {
    return 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]';
  }
  if (s.stage === 'Active' || s.stage === 'Seated') {
    return 'border-[#C2D6CC] bg-[#E8F0EA] text-[#174B4A]';
  }
  if (s.stage === 'NoShow') {
    return 'border-[#DDD6FE] bg-[#F1EBFE] text-[#5B21B6]';
  }
  return 'border-[#FDE68A] bg-[#FEF3E2] text-[#92400E]';
}

function UseCard({
  row,
  role,
  refreshing,
  reload,
  onError,
  update,
}: {
  row: Row;
  role: Role;
  refreshing: boolean;
  reload: () => void;
  onError: (msg: string) => void;
  update: (r: Row) => void;
}) {
  const [action, select] = useState('');
  const [actionVersion, setActionVersion] = useState('');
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
  const versionChangedWhileEditing = Boolean(action) && Boolean(actionVersion) && actionVersion !== row.version;
  const steps = getRecordSteps(s);
  const guidance = getNextStepGuidance(row, role);

  const labels: Record<string, string> = {
    escalate: 'Nhờ nhân viên đối soát', request: 'Yêu cầu giao xe miễn phí', withdraw: 'Rút yêu cầu giao xe', deliver: 'Đồng ý giao xe', decline: 'Từ chối giao xe',
    start: s.vehicle ? 'Bàn giao xe' : 'Nhận phòng', receive: 'Đã nhận và thanh toán đúng', dispute: 'Báo sai lệch',
    finish: s.vehicle ? 'Lập biên bản trả xe' : 'Trả phòng', agree: 'Đồng ý biên bản', assess: 'Chốt mức khấu trừ',
    repay: 'Ghi nhận hoàn bảo đảm', received: 'Đã nhận đủ tiền bảo đảm', complain: 'Phản ánh chất lượng',
    resolve: 'Trả lời và đóng phản ánh', verify: 'Đã xác minh đầy đủ', retry: 'Yêu cầu thực hiện lại',
    unserved: s.vehicle ? 'Báo chưa được giao xe' : 'Báo không được nhận phòng', noshow: 'Ghi nhận khách không đến',
    paid: 'Tôi đã thanh toán phần còn lại', collect: 'Xác nhận đã nhận đủ tiền', unpaid: role === 'admin' ? 'Kết luận chưa thanh toán' : 'Báo chưa nhận được tiền',
    collected: 'Xác nhận đã thu (có chứng từ)', contest: 'Phản đối ghi nhận vắng mặt', uphold: 'Giữ ghi nhận vắng mặt', overturn: 'Ghi nhận sai: hủy và hoàn tiền',
    ...(s.issue === 'Seating' && !restaurant ? { verify: 'Lỗi đối tác: hủy và hoàn tiền', retry: 'Đối tác không có lỗi: tiếp tục' } : {}),
    ...(s.issue === 'Overdue' ? { retry: 'Nhắc hai bên tiếp tục' } : {}),
    ...(stay ? { assess: 'Chốt phụ thu' } : {}),
    ...(restaurant ? {
      seat: 'Khách đã đến, nhận bàn', unserved: 'Báo chưa được nhận bàn',
      bill: 'Lập hóa đơn thực tế', agree: 'Đồng ý hóa đơn', escalate: 'Nhờ nhân viên xử lý',
      assess: 'Chốt số tiền hóa đơn', complain: 'Phản ánh / khiếu nại',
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
  const optional = ['deliver', 'withdraw', 'agree', 'receive', 'received', 'collect'].includes(action);
  const needsBasis = ['assess', 'collected', 'uphold', 'overturn'].includes(action) || (role === 'admin' && action === 'unpaid')
    || (action === 'finish' && value > 0) || (action === 'bill' && value !== row.totalPrice);
  const minNote = optional ? 0 : needsBasis ? 15 : 5;
  const duplicateLateFee = action === 'finish' && itemised && !!s.latePolicy && resolvedLines.some(line =>
    lineTotal(line) > 0 && /(?:trả(?:\s+(?:phòng|xe))?|phí)\s+(?:trễ|muộn)|late[\s-]*(?:check[\s-]*out|return|fee)/iu.test(line.name));
  const invalid = busy || duplicateLateFee || note.trim().length < minNote || !Number.isFinite(value) || value < 0
    || (itemised && ((action === 'bill' && lines.length === 0) || invalidLinePrices || resolvedLines.some(line => !line.name.trim() || !Number.isInteger(line.quantity) || line.quantity <= 0 || line.unitPrice < 0)))
    || (money && fixed === null && (amountValidation.error !== null || amountValidation.value === null));

  const resetAction = () => {
    select('');
    setActionVersion('');
    describe('');
    enter('');
    warn('');
  };

  const submit = async () => {
    wait(true);
    try {
      const [next] = await call(role, row.id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: row.version, action, note, amount: value, ...(itemised ? { lines: resolvedLines } : {}) }),
      });
      resetAction();
      update(next);
    } catch (err) {
      const message = opsError(err, 'Chưa ghi nhận. Kiểm tra số tiền, mã giao dịch và tải lại nếu đơn đã thay đổi.');
      resetAction();
      warn(message);
      onError(message);
    } finally {
      wait(false);
    }
  };

  const stageLabel = (restaurant ? restaurantStages[s.stage] : undefined) ?? stages[s.stage] ?? s.stage;
  const statusText = `${s.issue ? `Chờ nhân viên xử lý (${s.issue === 'Seating' && !restaurant ? 'Báo chưa được phục vụ' : issues[s.issue] ?? s.issue}) · ` : ''}${s.stage === 'Payment' && s.reported ? 'Khách báo đã thanh toán, chờ đối tác xác nhận đã nhận' : stageLabel}`;

  const actionButtonClass = (a: string) =>
    DANGER_ACTIONS.has(a) ? BTN_DANGER_OUTLINE : SECONDARY_ACTIONS.has(a) ? BTN_SECONDARY : BTN_PRIMARY;

  return (
    <section
      data-use={row.id}
      className="my-4 min-w-0 space-y-3 rounded-2xl border border-[#C2D6CC] bg-[#F6FAF7] p-4 text-sm text-[#1C2928] shadow-2xs sm:p-5 [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#DCE7E1] pb-3">
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1C2928]">
            <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
              assignment
            </span>
            <span>Biên bản dịch vụ · SR-{row.id} · {row.name}</span>
          </h3>
          <p
            role="status"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${stageBadgeTone(s)}`}
          >
            {statusText}
          </p>
        </div>
        <button
          type="button"
          disabled={busy || refreshing}
          onClick={() => { resetAction(); reload(); }}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#C2D6CC] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] disabled:opacity-50"
        >
          <span className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true">
            refresh
          </span>
          <span>{refreshing ? 'Đang tải...' : 'Tải lại trạng thái'}</span>
        </button>
      </div>

      {steps && (
        <ol
          aria-label="Tiến trình biên bản dịch vụ"
          className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCE7E1] bg-white px-3 py-2.5 sm:flex sm:items-center sm:gap-1"
        >
          {steps.map((step, index) => (
            <li key={step.label} className={`flex items-center gap-1.5 text-[11px] ${index < steps.length - 1 ? 'sm:flex-1' : ''}`}>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                  step.status === 'done'
                    ? 'bg-[#0E9F6E] text-white'
                    : step.status === 'current'
                    ? 'bg-[#174B4A] text-white ring-2 ring-[#174B4A]/20'
                    : step.status === 'issue'
                    ? 'bg-[#E02D4D] text-white'
                    : 'border border-[#D5DDD8] bg-[#EDF1EE] text-[#7C908B]'
                }`}
              >
                {step.status === 'done' ? '✓' : step.status === 'issue' ? '!' : index + 1}
              </span>
              <span
                className={`leading-tight ${
                  step.status === 'done'
                    ? 'font-bold text-[#065F46]'
                    : step.status === 'current'
                    ? 'font-extrabold text-[#174B4A]'
                    : step.status === 'issue'
                    ? 'font-bold text-[#991B1B]'
                    : 'font-medium text-[#7C908B]'
                }`}
              >
                {step.label}
              </span>
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`mx-1.5 hidden h-0.5 flex-1 sm:block ${step.status === 'done' ? 'bg-[#0E9F6E]' : 'bg-[#E3E9E5]'}`}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      {guidance && (
        <div className="flex items-start gap-2 rounded-xl border border-[#D4E4DC] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#2C423F]">
          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px] text-[#174B4A]" aria-hidden="true">
            info
          </span>
          <p>{guidance}</p>
        </div>
      )}

      {s.delivery && (
        <p className="rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs text-[#1C2928]">
          <strong>{s.stage === 'Delivery' ? 'Đề xuất giao xe' : 'Giao xe tại'}:</strong> {s.delivery}
        </p>
      )}

      {restaurant ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-[#5B6E69]">Dự kiến trả tại nhà hàng</span>
          <strong className="font-mono text-sm font-extrabold text-[#174B4A]">{formatVnd(s.balance)}</strong>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs">
            <span className="block text-[11px] font-medium text-[#5B6E69]">Phí dịch vụ tại chỗ</span>
            <strong className="font-mono text-sm font-extrabold text-[#1C2928]">{formatVnd(s.balance)}</strong>
          </div>
          <div className="rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs">
            <span className="block text-[11px] font-medium text-[#5B6E69]">Bảo đảm hoàn lại</span>
            <strong className="font-mono text-sm font-extrabold text-[#995436]">{formatVnd(s.security)}</strong>
          </div>
          <div className="rounded-xl border border-[#C2D6CC] bg-[#E8F0EA]/60 px-3 py-2 text-xs">
            <span className="block text-[11px] font-semibold text-[#174B4A]">Tổng thu khi nhận</span>
            <strong className="font-mono text-sm font-extrabold text-[#174B4A]">{formatVnd(s.balance + s.security)}</strong>
          </div>
        </div>
      )}

      {stay && s.guests != null && (
        <p className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C2928]">
          <span className="material-symbols-outlined text-[15px] text-[#174B4A]" aria-hidden="true">group</span>
          <span>{s.guests} khách lưu trú</span>
        </p>
      )}

      {s.latePolicy && <ReturnTerms terms={{ securityPerUnit: 0, policy: s.latePolicy }} quantity={1} vehicle={s.vehicle} />}

      {s.latePolicy && row.endsAt && (
        <p className="text-xs text-[#3B4E4A]">
          <strong className="text-[#1C2928]">Hạn trả:</strong> {formatVietnamDateTime(row.endsAt)}
          {s.stage === 'Active' && (
            <> · Tạm tính trả trễ <strong>{formatVnd(row.lateFeePreview ?? 0)}</strong>. Phí được chốt theo giờ hệ thống khi lập biên bản trả. Không nhập lại vào phụ thu.</>
          )}
        </p>
      )}

      {!!s.lateFee && (
        <p data-late-fee className="rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]">
          Phí trả trễ tự động {formatVnd(s.lateFee)} · Đã tính trong bảng kê trước điều chỉnh.
        </p>
      )}

      {s.security > 0 && ['Condition', 'Payment', 'Repay', 'Refund', 'Closed', 'Resolved'].includes(s.stage) && (
        <p className="rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs font-semibold text-[#1C2928]">
          {s.stage === 'Condition' && 'Dự kiến · '}Khấu trừ {formatVnd(s.deduction)} · Hoàn bảo đảm {formatVnd(s.security - s.deduction)}
        </p>
      )}

      {!!s.lines?.length && <Lines lines={s.lines} />}
      <Money row={row} />

      {s.entries.length > 0 && (() => {
        const recent = s.entries.slice().reverse();
        const latest = recent[0];
        const older = recent.slice(1);
        const renderEntry = (e: Entry, key: number) => (
          <li key={key} className="border-l-2 border-[#C2D6CC] pl-3 text-xs">
            <small className="block text-[11px] text-[#5B6E69]">
              {formatVietnamDateTime(e.at)} · <strong className="text-[#1C2928]">{actors[e.role] ?? e.role}</strong>
            </small>
            <p className="mt-0.5 text-[#1C2928]">
              <strong className="font-semibold">
                {labels[e.action] ?? (e.action === 'remind' ? 'Nhắc hoàn tất biên bản' : e.action === 'overdue' ? 'Chuyển nhân viên do quá hạn' : e.action === 'change' ? 'Áp dụng thay đổi đơn' : e.action)}
              </strong>
              {e.amount > 0 && <span className="ml-1 font-mono font-bold text-[#174B4A]">{formatVnd(e.amount)}</span>}
              {e.note && <span className="text-[#5B6E69]"> · {e.note}</span>}
            </p>
          </li>
        );
        return (
          <div className="space-y-2 rounded-xl border border-[#DCE7E1] bg-white p-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">Lịch sử biên bản</h4>
            <ol className="space-y-2">{renderEntry(latest, 0)}</ol>
            {older.length > 0 && (
              <details className="pt-1 text-xs">
                <summary className="cursor-pointer font-bold text-[#174B4A] hover:underline">
                  Xem thêm {older.length} mốc lịch sử trước đó
                </summary>
                <ol className="mt-2 space-y-2">{older.map((e, i) => renderEntry(e, i + 1))}</ol>
              </details>
            )}
          </div>
        );
      })()}

      {row.actions.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {row.actions.map(a => (
            <button
              key={a}
              data-action={a}
              disabled={busy}
              type="button"
              className={actionButtonClass(a)}
              onClick={() => {
                select(a);
                setActionVersion(row.version);
                describe('');
                enter('');
                warn('');
                setLines(a === 'bill' || (a === 'finish' && stay) ? [{ name: a === 'bill' ? '' : 'Phụ thu', kind: a === 'bill' ? 'item' : 'surcharge', quantity: 1, unitPriceText: '0' }] : []);
              }}
            >
              {labels[a] ?? a}
            </button>
          ))}
        </div>
      )}

      {action && (
        <div className="space-y-3 rounded-xl border-2 border-[#174B4A]/30 bg-white p-4 shadow-sm">
          <strong className="block text-sm font-extrabold text-[#1C2928]">{labels[action] ?? action}</strong>
          {versionChangedWhileEditing && (
            <p role="status" className="rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]">
              Biên bản vừa có cập nhật mới từ bên còn lại. Hãy đóng biểu mẫu hoặc bấm Tải lại trạng thái để xem thông tin mới nhất.
            </p>
          )}
          {itemised && action === 'finish' && stay ? (
            <p className="text-xs text-[#5B6E69]">Không có phụ thu thì xóa hết các dòng và lập biên bản với tổng 0.</p>
          ) : null}
          {itemised && <LineEditor lines={lines} onChange={setLines} />}
          {duplicateLateFee && (
            <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs font-semibold text-[#991B1B]">
              Hệ thống đã tính phí trả trễ. Hãy xóa dòng phí nhập thêm để tránh thu hai lần.
            </p>
          )}
          {!optional && (
            <label className="block text-xs font-bold text-[#1C2928]">
              {action === 'request' ? 'Địa chỉ giao xe, không phụ thu. Nếu bị từ chối, nhận tại điểm ban đầu.' :
                action === 'start' ? (s.vehicle ? 'Biển số, số km, xăng, hiện trạng xe và chứng từ thu' : 'Phòng, hiện trạng và chứng từ thu') :
                action === 'repay' ? 'Mã giao dịch hoặc biên nhận đã hoàn' :
                action === 'finish' && stay ? 'Giờ trả phòng, tình trạng phòng và căn cứ phụ thu' :
                action === 'finish' ? 'Tình trạng khi trả và căn cứ thiệt hại nếu có khấu trừ' :
                action === 'seat' ? 'Số khách thực tế, bàn hoặc khu vực, giờ đến' :
                action === 'bill' ? 'Căn cứ hóa đơn, nhất là khi khác giá dự kiến' :
                action === 'noshow' ? 'Đã liên hệ khách thế nào, giờ ghi nhận' :
                action === 'paid' ? 'Hình thức và thời điểm thanh toán (tiền mặt, chuyển khoản...)' :
                action === 'unpaid' ? (role === 'admin' ? 'Căn cứ kết luận chưa thanh toán' : 'Số tiền chưa nhận được và cách bạn đã kiểm tra') :
                action === 'collected' ? 'Chứng từ đã đối chiếu (sao kê, biên nhận có chữ ký...)' :
                action === 'contest' ? 'Bạn đã đến lúc nào, ai đã tiếp, căn cứ (tin nhắn, hóa đơn...)' :
                action === 'unserved' ? 'Chuyện gì đã xảy ra (không tìm thấy đặt chỗ, hết chỗ, thu thêm ngoài thỏa thuận...)' : 'Lý do, căn cứ hoặc kết luận xử lý'}{' '}
              <span className="font-normal text-[#5B6E69]">({minNote}–600 ký tự)</span>
              <textarea
                className={`${INPUT_CLASS} min-h-20 font-normal`}
                maxLength={600}
                value={note}
                onChange={e => describe(e.target.value)}
              />
            </label>
          )}
          {money && (fixed !== null ? (
            <p className="rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2 text-xs text-[#1C2928]">
              Số tiền: <strong className="font-mono text-sm text-[#174B4A]">{formatVnd(fixed)}</strong>
            </p>
          ) : (
            <div>
              <label htmlFor={`ops-amount-${row.id}`} className="block text-xs font-bold text-[#1C2928]">
                {action === 'assess' && (restaurant || stay || bill > 0) ? 'Số tiền chốt, tối đa' : 'Khấu trừ tối đa'} {formatVnd(limit)}
              </label>
              <VndAmountInput
                id={`ops-amount-${row.id}`}
                wrapperClassName="mt-1"
                inputClassName={VND_INPUT_CLASS}
                placeholder="0"
                value={amount}
                error={amount.trim() !== '' ? amountValidation.error : null}
                announceError={!error}
                onValueChange={enter}
              />
            </div>
          ))}
          {error && (
            <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs font-semibold text-[#991B1B]">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" data-save className={BTN_PRIMARY} disabled={invalid} onClick={submit}>
              {busy ? 'Đang ghi nhận...' : 'Xác nhận ghi nhận'}
            </button>
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={resetAction}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

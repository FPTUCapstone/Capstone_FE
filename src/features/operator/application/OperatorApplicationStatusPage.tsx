'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { PartnerShell } from '@/components/layout/PartnerShell';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ROUTES } from '@/lib/routes';
import { webRefresh } from '@/lib/authApi';
import { getOperatorApplication, OperatorApplicationError, type OperatorApplication } from './operatorApplicationApi';
import { operatorMessage } from './operatorMessages';
import { documentTypeLabel, onboardingStatusLabel } from '@/lib/displayLabels';

function dateTime(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleString('vi-VN');
}

export function OperatorApplicationStatusPage() {
  const router = useRouter();
  const [application, setApplication] = useState<OperatorApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [openingContract, setOpeningContract] = useState(false);
  const [contractError, setContractError] = useState('');
  async function openContract() {
    if (openingContract) return;
    setOpeningContract(true); setContractError('');
    try {
      const session = await webRefresh();
      if (session.onboardingState !== 'AwaitingSignature' && session.onboardingState !== 'Active') throw new Error('Unresolved onboarding');
      router.replace(ROUTES.partner.contract);
    } catch { setContractError('Chưa làm mới được trạng thái tài khoản. Vui lòng thử lại.'); }
    finally { setOpeningContract(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    void getOperatorApplication(controller.signal)
      .then(setApplication)
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof OperatorApplicationError && reason.status === 401) {
          router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.partner.application)}`);
          return;
        }
        setError(reason instanceof OperatorApplicationError && reason.status === 404
          ? 'Không tìm thấy hồ sơ đơn vị tổ chức tour.' : operatorMessage('MSG127'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload, router]);

  if (loading) {
    return <PartnerShell title="Trạng thái hồ sơ đối tác" description="Đang tải hồ sơ hiện tại của bạn."><div role="status" className="h-40 animate-pulse rounded-3xl bg-white"><span className="sr-only">Đang tải hồ sơ</span></div></PartnerShell>;
  }
  if (error || !application) {
    return <PartnerShell title="Trạng thái hồ sơ đối tác" description="Xem tình trạng hồ sơ của bạn."><FeedbackAlert tone="error" title="Không tải được hồ sơ">{error ?? operatorMessage('MSG127')}</FeedbackAlert><button type="button" className="mt-4 rounded-xl bg-[#103B39] px-5 py-3 font-bold text-white" onClick={() => { setLoading(true); setError(null); setApplication(null); setReload((value) => value + 1); }}>Thử lại</button></PartnerShell>;
  }

  const rejected = application.approvalStatus === 'Rejected';
  const pending = application.approvalStatus === 'PendingApproval';
  const awaitingSignature = application.userStatus === 'PendingContractSignature';
  return (
    <PartnerShell title="Trạng thái hồ sơ đối tác" description="Xem tình trạng mới nhất của hồ sơ đơn vị tổ chức tour.">
      <section className="rounded-3xl border border-[#DCE2DD] bg-white p-6 shadow-[0_16px_45px_rgba(0,21,42,0.08)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><StatusBadge tone={pending ? 'warning' : rejected ? 'danger' : 'teal'}>{onboardingStatusLabel(application.approvalStatus)}</StatusBadge><h2 className="mt-4 text-2xl font-extrabold text-[#1C2928]">{application.companyName}</h2></div>
          <span className="font-mono text-xs font-bold text-[#5B6E69]">Hồ sơ #{application.userId}</span>
        </div>
        {rejected && <div className="mt-6"><FeedbackAlert tone="error" title="Lý do từ chối gần nhất">{application.rejectionReason || 'Chưa ghi nhận lý do.'}</FeedbackAlert><p className="mt-2 text-xs text-[#5B6E69]">Đã xem xét lúc: {dateTime(application.reviewedAtUtc)}</p></div>}
        {pending && <div className="mt-6"><FeedbackAlert>Quyền truy cập khu vực đối tác vẫn bị khóa trong khi hồ sơ đang được xem xét.</FeedbackAlert></div>}
        {!pending && !rejected && <div className="mt-6"><FeedbackAlert tone="success">{awaitingSignature ? 'Hồ sơ đã được duyệt. Hãy ký hợp đồng hợp tác để kích hoạt tài khoản.' : 'Hồ sơ của bạn đã được duyệt.'}</FeedbackAlert>{awaitingSignature && <button type="button" disabled={openingContract} onClick={() => void openContract()} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-white disabled:opacity-60">{openingContract ? 'Đang cập nhật…' : 'Xem và ký hợp đồng'}</button>}{contractError && <p role="alert" className="mt-2 text-sm text-red-700">{contractError}</p>}</div>}
        <dl className="mt-7 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#F7F5EF] p-4"><dt className="text-xs font-bold uppercase text-[#5B6E69]">Tài khoản</dt><dd className="mt-2 font-extrabold text-[#1C2928]">{onboardingStatusLabel(application.userStatus)}</dd></div>
          <div className="rounded-2xl bg-[#F7F5EF] p-4"><dt className="text-xs font-bold uppercase text-[#5B6E69]">Hồ sơ</dt><dd className="mt-2 font-extrabold text-[#1C2928]">{onboardingStatusLabel(application.approvalStatus)}</dd></div>
          <div className="rounded-2xl bg-[#F7F5EF] p-4"><dt className="text-xs font-bold uppercase text-[#5B6E69]">Số lần nộp lại</dt><dd className="mt-2 font-extrabold text-[#1C2928]">{application.resubmissionCount}</dd></div>
        </dl>
        <div className="mt-7 space-y-3 border-t border-[#DCE2DD] pt-6">
          <h3 className="font-extrabold text-[#1C2928]">Giấy tờ</h3>
          {application.documents.map((document) => <div key={document.documentId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><span className="font-semibold">{documentTypeLabel(document.documentType)} #{document.documentId} · {onboardingStatusLabel(document.status)}</span>{document.downloadUrl ? <a href={document.downloadUrl} target="_blank" rel="noreferrer" className="font-bold text-[#103B39]">Xem giấy tờ</a> : <span className="text-sm text-[#5B6E69]">Không khả dụng</span>}</div>)}
          {rejected && <Link href={ROUTES.partner.resubmitApplication} className="flex min-h-11 items-center justify-center rounded-xl bg-[#eb5b49] px-5 py-3 text-sm font-bold text-white sm:ml-auto sm:w-fit">Nộp lại hồ sơ</Link>}
        </div>
      </section>
    </PartnerShell>
  );
}

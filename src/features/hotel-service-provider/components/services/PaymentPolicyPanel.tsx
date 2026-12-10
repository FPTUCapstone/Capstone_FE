'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ROUTES } from '@/lib/routes';
import { PaymentPolicyService, type PaymentPolicyInfo } from '../../services/paymentPolicyService';

type Choice = 'PayAtVenue' | 'Full';

const BUTTON =
  'inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-60';

/**
 * TM-231 S2: how travelers pay for one service. Only pay-at-venue and full prepayment can be chosen; the percentage
 * deposit is retired and is shown read-only when an old service still carries it.
 */
export function PaymentPolicyPanel({ serviceId, isVi }: { serviceId: number; isVi: boolean }) {
  // A new key resets every piece of state when another service is edited.
  return <PaymentPolicyPanelBody key={serviceId} serviceId={serviceId} isVi={isVi} />;
}

function PaymentPolicyPanelBody({ serviceId, isVi }: { serviceId: number; isVi: boolean }) {
  const [info, setInfo] = useState<PaymentPolicyInfo | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    PaymentPolicyService.get(serviceId)
      .then((result) => {
        if (cancelled) return;
        setInfo(result);
        setChoice(result.paymentPolicy === 'Deposit' ? null : result.paymentPolicy);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setLoadError(reason instanceof Error ? reason.message : isVi ? 'Chưa thể tải chính sách thanh toán.' : 'Unable to load the payment policy.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [serviceId, retry, isVi]);

  function reload() {
    setLoading(true); setLoadError(''); setRetry((value) => value + 1);
  }

  async function save() {
    if (!choice || saving) return;
    setSaving(true); setError(''); setSaved(false);
    try {
      const next = await PaymentPolicyService.update(serviceId, choice);
      setInfo(next);
      setChoice(next.paymentPolicy === 'Deposit' ? null : next.paymentPolicy);
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : isVi ? 'Chưa thể lưu chính sách thanh toán.' : 'Unable to save the payment policy.');
    } finally { setSaving(false); }
  }

  const options: { value: Choice; label: string; hint: string }[] = [
    {
      value: 'PayAtVenue',
      label: isVi ? 'Thanh toán tại chỗ' : 'Pay at the venue',
      hint: isVi ? 'Khách trả trực tiếp cho bạn khi sử dụng dịch vụ.' : 'The traveler pays you directly when using the service.',
    },
    {
      value: 'Full',
      label: isVi ? 'Thanh toán trước toàn bộ' : 'Pay in full online',
      hint: isVi ? 'Khách thanh toán trực tuyến vào kênh payOS của bạn sau khi bạn chấp nhận yêu cầu.' : 'The traveler pays online into your payOS channel after you accept the request.',
    },
  ];
  const unchanged = !!info && info.paymentPolicy !== 'Deposit' && choice === info.paymentPolicy;

  return (
    <section aria-labelledby={`payment-policy-${serviceId}`} className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
      <div>
        <h2 id={`payment-policy-${serviceId}`} className="text-base font-extrabold text-[#1C2928]">{isVi ? 'Thanh toán' : 'Payment'}</h2>
        <p className="mt-1 text-xs text-[#5B6E69]">{isVi ? 'Chọn cách khách thanh toán cho dịch vụ này.' : 'Choose how travelers pay for this service.'}</p>
      </div>
      {loading && <p role="status" className="text-xs text-[#5B6E69]">{isVi ? 'Đang tải chính sách thanh toán…' : 'Loading the payment policy…'}</p>}
      {!loading && loadError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-semibold text-[#991B1B]">
          <span>{loadError}</span>
          <button type="button" onClick={reload} className="rounded-lg border border-[#991B1B] px-3 py-1 font-bold">{isVi ? 'Thử lại' : 'Retry'}</button>
        </div>
      )}
      {!loading && info && (
        <>
          {info.paymentPolicy === 'Deposit' && (
            <p className="rounded-xl bg-[#FEF3E2] px-4 py-3 text-xs text-[#92400E]">
              {isVi
                ? `Dịch vụ này đang dùng Đặt cọc (đã ngừng)${info.depositPercent ? ` ${info.depositPercent}%` : ''}. Chọn một trong hai cách bên dưới để thay thế.`
                : `This service still uses the retired deposit policy${info.depositPercent ? ` (${info.depositPercent}%)` : ''}. Pick one of the two options below to replace it.`}
            </p>
          )}
          <fieldset disabled={saving} className="space-y-3">
            <legend className="sr-only">{isVi ? 'Chính sách thanh toán' : 'Payment policy'}</legend>
            {options.map(({ value, label, hint }) => {
              const blocked = value === 'Full' && !info.onlinePaymentAvailable;
              return (
                <label key={value} className={`flex items-start gap-3 rounded-xl border border-[#DCE2DD] p-4 text-sm ${blocked ? 'opacity-60' : 'cursor-pointer'}`}>
                  <input type="radio" name={`payment-policy-${serviceId}`} value={value} checked={choice === value} disabled={blocked} onChange={() => { setChoice(value); setSaved(false); setError(''); }} className="mt-1" />
                  <span><span className="block font-bold text-[#1C2928]">{label}</span><span className="block text-xs text-[#5B6E69]">{hint}</span></span>
                </label>
              );
            })}
          </fieldset>
          {!info.onlinePaymentAvailable && (
            <p className="text-xs text-[#5B6E69]">
              {isVi ? 'Kênh thanh toán của bạn chưa sẵn sàng nên chưa thể bật thanh toán trước. ' : 'Your payment channel is not ready, so prepayment cannot be turned on yet. '}
              <Link href={ROUTES.provider.paymentSettings} className="font-bold text-[#174B4A] underline">{isVi ? 'Kết nối kênh thanh toán' : 'Connect a payment channel'}</Link>
            </p>
          )}
          {error && <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-semibold text-[#991B1B]">{error}</p>}
          {saved && <p role="status" className="rounded-xl bg-[#E8F0EA] px-4 py-3 text-xs font-semibold text-[#174B4A]">{isVi ? 'Đã lưu chính sách thanh toán.' : 'Payment policy saved.'}</p>}
          <div className="flex justify-end">
            <button type="button" onClick={() => void save()} disabled={!choice || unchanged || saving} className={BUTTON}>
              {saving ? (isVi ? 'Đang lưu…' : 'Saving…') : isVi ? 'Lưu chính sách thanh toán' : 'Save payment policy'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

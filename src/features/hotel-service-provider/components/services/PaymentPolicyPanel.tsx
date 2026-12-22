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
export function PaymentPolicyPanel({ serviceId, category }: { serviceId: number; category?: string }) {
  // A new key resets every piece of state when another service is edited.
  return <PaymentPolicyPanelBody key={serviceId} serviceId={serviceId} category={category} />;
}

function PaymentPolicyPanelBody({ serviceId, category }: { serviceId: number; category?: string }) {
  // TM-253 (D1): a restaurant price is an estimate settled on the bill, so it is paid at the venue only.
  const restaurant = category === 'Restaurant';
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
        if (!cancelled) setLoadError(reason instanceof Error ? reason.message : 'Chưa thể tải chính sách thanh toán.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [serviceId, retry]);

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
      setError(reason instanceof Error ? reason.message : 'Chưa thể lưu chính sách thanh toán.');
    } finally { setSaving(false); }
  }

  const allOptions: { value: Choice; label: string; hint: string }[] = [
    {
      value: 'PayAtVenue',
      label: 'Thanh toán tại chỗ',
      hint: 'Khách trả trực tiếp cho bạn khi sử dụng dịch vụ.',
    },
    {
      value: 'Full',
      label: 'Thanh toán trước toàn bộ',
      hint: 'Khách thanh toán trực tuyến vào kênh payOS của bạn sau khi bạn chấp nhận yêu cầu.',
    },
  ];
  const options = restaurant ? allOptions.filter((option) => option.value === 'PayAtVenue') : allOptions;
  const unchanged = !!info && info.paymentPolicy !== 'Deposit' && choice === info.paymentPolicy;

  return (
    <section aria-labelledby={`payment-policy-${serviceId}`} className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
      <div>
        <h2 id={`payment-policy-${serviceId}`} className="text-base font-extrabold text-[#1C2928]">{'Thanh toán'}</h2>
        <p className="mt-1 text-xs text-[#5B6E69]">{'Chọn cách khách thanh toán cho dịch vụ này.'}</p>
      </div>
      {loading && <p role="status" className="text-xs text-[#5B6E69]">{'Đang tải chính sách thanh toán…'}</p>}
      {!loading && loadError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-semibold text-[#991B1B]">
          <span>{loadError}</span>
          <button type="button" onClick={reload} className="rounded-lg border border-[#991B1B] px-3 py-1 font-bold">{'Thử lại'}</button>
        </div>
      )}
      {!loading && info && (
        <>
          {info.paymentPolicy === 'Deposit' && (
            <p className="rounded-xl bg-[#FEF3E2] px-4 py-3 text-xs text-[#92400E]">
              {`Dịch vụ này đang dùng Đặt cọc (đã ngừng)${info.depositPercent ? ` ${info.depositPercent}%` : ''}. Chọn một trong hai cách bên dưới để thay thế.`}
            </p>
          )}
          <fieldset disabled={saving} className="space-y-3">
            <legend className="sr-only">{'Chính sách thanh toán'}</legend>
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
          {restaurant && (
            <p className="text-xs text-[#5B6E69]">
              {'Nhà hàng chỉ nhận thanh toán tại nhà hàng: giá đặt bàn là ngân sách ước tính, khách trả theo hóa đơn thực tế.'}
            </p>
          )}
          {!restaurant && !info.onlinePaymentAvailable && (
            <p className="text-xs text-[#5B6E69]">
              {'Kênh thanh toán của bạn chưa sẵn sàng nên chưa thể bật thanh toán trước. '}
              <Link href={ROUTES.provider.paymentSettings} className="font-bold text-[#174B4A] underline">{'Kết nối kênh thanh toán'}</Link>
            </p>
          )}
          {error && <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-semibold text-[#991B1B]">{error}</p>}
          {saved && <p role="status" className="rounded-xl bg-[#E8F0EA] px-4 py-3 text-xs font-semibold text-[#174B4A]">{'Đã lưu chính sách thanh toán.'}</p>}
          <div className="flex justify-end">
            <button type="button" onClick={() => void save()} disabled={!choice || unchanged || saving} className={BUTTON}>
              {saving ? ('Đang lưu…') : 'Lưu chính sách thanh toán'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

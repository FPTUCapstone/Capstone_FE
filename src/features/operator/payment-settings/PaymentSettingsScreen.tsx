'use client';
import { errorText } from '@/lib/vietnameseText';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ActionButton } from '@/components/ui/ActionButton';
import { TextField } from '@/components/ui/FormControls';
import { CHANNEL_LABELS, EMPTY_CREDENTIALS, channelDate, type ChannelCredentials, type PaymentChannel } from './paymentChannel';
import { getChannel, submitChannel, verifyChannel, type ChannelActor } from './paymentChannelService';

const fields: { key: keyof ChannelCredentials; label: string; maxLength: number; secret?: boolean; placeholder?: string }[] = [
  { key: 'clientId', label: 'Client ID', maxLength: 500, secret: true },
  { key: 'apiKey', label: 'API Key', maxLength: 500, secret: true },
  { key: 'checksumKey', label: 'Checksum Key', maxLength: 500, secret: true },
  { key: 'beneficiaryAccountNumber', label: 'Số tài khoản nhận', maxLength: 50 },
  { key: 'beneficiaryAccountName', label: 'Tên chủ tài khoản', maxLength: 200 },
  { key: 'beneficiaryBankCode', label: 'Mã ngân hàng', maxLength: 20, placeholder: 'Ví dụ: VCB hoặc mã BIN VietQR' },
];
/** The same screen serves a Tour Operator and (TM-231) a Service Provider; only the routes and the intro/guide wording differ. */
export function PaymentSettingsScreen({ actor = 'operator' }: { actor?: ChannelActor } = {}) {
  const [channel, setChannel] = useState<PaymentChannel | null>(null);
  const [form, setForm] = useState<ChannelCredentials>({ ...EMPTY_CREDENTIALS });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    getChannel(controller.signal, actor).then((result) => { if (!controller.signal.aborted) setChannel(result); }).catch((reason: unknown) => { if (!controller.signal.aborted) setError(errorText(reason, 'Chưa thể tải kênh.')); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry, actor]);
  async function mutate(kind: 'save' | 'verify') {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const next = kind === 'save' ? await submitChannel(Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])) as unknown as ChannelCredentials, actor) : await verifyChannel(actor);
      setChannel(next);
      if (kind === 'save') setForm({ ...EMPTY_CREDENTIALS });
      setNotice(kind === 'save' ? 'Đã lưu thông tin. Tiếp tục kiểm tra kết nối.' : next.status === 'Ready' ? 'Kênh đã sẵn sàng nhận thanh toán.' : 'Đã gửi kiểm tra kết nối. Kênh chưa sẵn sàng cho tới khi hoàn tất xác minh.');
    } catch (reason) {
      setError(errorText(reason, 'Chưa thể xử lý yêu cầu.'));
      // Verification can persist ConnectionError even when the API returns failure.
      try { setChannel(await getChannel(undefined, actor)); } catch { /* Preserve last known status; show original failure. */ }
    } finally { setBusy(false); }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = fields.find(({ key }) => !form[key].trim());
    if (missing) { setError('Vui lòng điền đủ thông tin kết nối và tài khoản nhận.'); formRef.current?.querySelector<HTMLInputElement>(`[name="${missing.key}"]`)?.focus(); return; }
    void mutate('save');
  }
  return <div className="max-w-5xl space-y-6" lang="vi">
    <header><h1 className="text-2xl font-bold text-brand-textPrimary">Kết nối thanh toán payOS</h1><p className="mt-2 text-sm text-brand-textSecondary">{actor === 'provider' ? 'Kết nối kênh payOS của doanh nghiệp để khách thanh toán trước cho dịch vụ của bạn (toàn bộ số tiền); tiền vào thẳng kênh của bạn. Chưa kết nối, dịch vụ vẫn nhận yêu cầu và thu tiền tại nơi cung cấp.' : 'Kết nối kênh nhận tiền của doanh nghiệp trước khi gửi tour xét duyệt. Bạn vẫn có thể lưu tour nháp.'}</p></header>
    <ProviderChannelGuide actor={actor} />
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {notice && <p role="status" className="rounded-xl bg-brand-lightTeal p-4 text-sm text-brand-textPrimary">{notice}</p>}
    {loading ? <p role="status">Đang tải kênh thanh toán…</p> : !channel ? <ActionButton onClick={() => { setError(''); setLoading(true); setRetry((value) => value + 1); }}>Thử lại</ActionButton> : <>
      <section className="rounded-2xl border border-brand-border bg-white p-5 sm:p-6" aria-label="Trạng thái kênh">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">{CHANNEL_LABELS[channel.status]}</h2><ActionButton variant="outline" disabled={busy} onClick={() => { setError(''); setLoading(true); setRetry((value) => value + 1); }}>Tải lại trạng thái</ActionButton></div>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          {([['Chủ tài khoản', channel.beneficiaryAccountName ?? 'Chưa cung cấp'], ['Tài khoản nhận', channel.beneficiaryAccountNumberMasked ?? 'Chưa cung cấp'], ['Mã ngân hàng', channel.beneficiaryBankCode ?? 'Chưa cung cấp'], ['Webhook đăng ký lúc', channelDate(channel.webhookRegisteredAt)], ['Kết nối lúc', channelDate(channel.connectedAt)], ['Kiểm tra gần nhất', channelDate(channel.lastVerifiedAt)]]).map(([label, value]) => <div key={label}><dt className="text-brand-textSecondary">{label}</dt><dd className="mt-1 break-words font-semibold">{value}</dd></div>)}
        </dl>
        {channel.status === 'PendingVerification' && <p className="mt-4 text-sm text-brand-textSecondary">Thông tin đang chờ xác minh. Việc lưu thông tin không đồng nghĩa đã được duyệt.</p>}
        {channel.status === 'Disabled' && <p className="mt-4 text-sm text-brand-textSecondary">Kênh đã bị vô hiệu hóa. Liên hệ bộ phận hỗ trợ để được hướng dẫn.</p>}
        {channel.allowedActions.includes('verify') && <ActionButton className="mt-4" loading={busy} onClick={() => void mutate('verify')}>Kiểm tra kết nối</ActionButton>}
      </section>
      {channel.allowedActions.includes('submit_credentials') && <form ref={formRef} onSubmit={save} noValidate className="rounded-2xl border border-brand-border bg-white p-5 sm:p-6">
        <h2 className="font-bold">Thông tin kênh và người nhận</h2>
        <p className="mt-2 text-sm text-brand-textSecondary">Lấy ba khóa từ cấu hình kênh payOS. Không nhập mật khẩu payOS, mật khẩu ngân hàng hoặc OTP. Khóa đã lưu sẽ không được hiển thị lại.</p>
        {channel.status === 'Ready' && <p className="mt-3 text-sm text-amber-800">Lưu thông tin mới sẽ đưa kênh về chờ xác minh. Hãy kiểm tra lại thông tin trước khi thay đổi.</p>}
        <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2"><legend className="sr-only">Cấu hình kết nối</legend>{fields.map(({ key, label, maxLength, secret, placeholder }) => <TextField key={key} name={key} label={label} type={secret ? 'password' : 'text'} value={form[key]} placeholder={placeholder} required maxLength={maxLength} autoComplete={secret ? 'new-password' : 'off'} spellCheck={false} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />)}</fieldset>
        <ActionButton type="submit" loading={busy} className="mt-5">Lưu thông tin kết nối</ActionButton>
      </form>}
    </>}
  </div>;
}

function ProviderChannelGuide({ actor }: { actor: ChannelActor }) {
  return <details className="rounded-2xl border border-brand-border bg-white p-5 sm:p-6">
    <summary className="cursor-pointer font-bold">Cách tạo kênh payOS</summary>
    <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-brand-textSecondary">
      <li>Đăng ký tài khoản payOS cho doanh nghiệp và tạo một kênh thanh toán gắn với tài khoản ngân hàng nhận tiền.</li>
      <li>Lấy Client ID, API Key, Checksum Key trong cấu hình kênh, rồi nhập vào biểu mẫu bên dưới cùng thông tin tài khoản nhận.</li>
      <li>Bấm Kiểm tra kết nối để TripMate đăng ký webhook nhận kết quả thanh toán cho kênh của bạn.</li>
      <li>{actor === 'provider'
        ? 'Chờ TripMate duyệt kênh. Khi trạng thái là Sẵn sàng nhận thanh toán, bạn mới bật được thanh toán trước cho từng dịch vụ.'
        : 'Chờ TripMate duyệt kênh. Khi trạng thái là Sẵn sàng nhận thanh toán, bạn có thể gửi gói tour xét duyệt và nhận tiền đặt tour.'}</li>
    </ol>
  </details>;
}

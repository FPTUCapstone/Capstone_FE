import Link from 'next/link';

import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { StatusBadge } from '@/components/ui/StatusBadge';

export function ApplicationSubmitted({ email, deliveryFailed }: { email: string; deliveryFailed: boolean }) {
  return (
    <section className="rounded-3xl border border-[#9edbd2] bg-white p-6 shadow-[0_16px_45px_rgba(0,21,42,0.08)] sm:p-8" aria-labelledby="application-submitted-title">
      <StatusBadge tone="coral">Đã gửi hồ sơ</StatusBadge>
      <h2 id="application-submitted-title" className="mt-4 text-2xl font-extrabold text-[#1C2928]">Hồ sơ của bạn đang được xem xét.</h2>
      <div className="mt-5">
        <FeedbackAlert tone="success">Hồ sơ doanh nghiệp của bạn đã được gửi để xác minh. Quản trị viên sẽ duyệt trong 1-2 ngày làm việc.</FeedbackAlert>
      </div>
      <div className="mt-4">
        <FeedbackAlert tone={deliveryFailed ? 'warning' : 'info'}>
          {deliveryFailed
            ? 'Hồ sơ đã được lưu nhưng chưa gửi được email xác minh. Hãy yêu cầu liên kết mới bên dưới.'
            : 'Đăng ký tài khoản thành công! Vui lòng xác minh Email/OTP để kích hoạt tài khoản.'}
        </FeedbackAlert>
      </div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-[#F7F5EF] p-4"><dt className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">Tài khoản</dt><dd className="mt-2 font-extrabold text-[#1C2928]">Chờ duyệt</dd></div>
        <div className="rounded-2xl bg-[#F7F5EF] p-4"><dt className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">Hồ sơ</dt><dd className="mt-2 font-extrabold text-[#1C2928]">Chờ duyệt</dd></div>
      </dl>
      <p className="mt-6 text-sm leading-relaxed text-[#5B6E69]">Các chức năng dành cho đối tác vẫn bị khóa cho đến khi hồ sơ được duyệt.</p>
      <Link href={`/verify-account?flow=operator&email=${encodeURIComponent(email)}${deliveryFailed ? '&delivery=failed' : ''}`} className="mt-6 flex min-h-11 items-center justify-center rounded-xl bg-[#103B39] px-5 py-3 text-sm font-bold text-white hover:bg-[#174B4A]">Tiếp tục xác minh email</Link>
    </section>
  );
}

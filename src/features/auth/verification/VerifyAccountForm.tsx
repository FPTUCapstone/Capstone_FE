'use client';

import { useState } from 'react';
import Link from 'next/link';
import { sendEmailVerification, signInWithEmailAndPassword } from 'firebase/auth';

import { getFirebaseAuth } from '@/lib/firebase';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { isTooManyRequestsError, mapFirebaseAuthError } from '@/lib/authErrorMapper';
import { useVerificationEmailCooldown } from '@/lib/useVerificationEmailCooldown';
import { ROUTES } from '@/lib/routes';
import { withReturnUrl } from '@/features/auth/routing/returnUrl';
import { verificationContinuePath } from '@/features/auth/verification/verificationFlow';

type Feedback = {
  tone: 'info' | 'error' | 'success' | 'warning';
  message: string;
};

type VerifyAccountFormProps = { deliveryFailed?: boolean; email?: string; flow?: string; returnUrl?: string };

export function VerifyAccountForm({ deliveryFailed = false, email = '', flow, returnUrl }: VerifyAccountFormProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(
    deliveryFailed
      ? {
          tone: 'warning',
          message:
            'Không gửi được email xác minh đầu tiên. Vui lòng yêu cầu liên kết mới bên dưới.',
        }
      : null,
  );
  const [resending, setResending] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState(email);
  const [recoveryPassword, setRecoveryPassword] = useState('');

  // 60-second cooldown for resending verification email
  const { secondsLeft, isOnCooldown, startCooldown } = useVerificationEmailCooldown(60);

  async function handleResendEmail() {
    if (isOnCooldown || resending) return;
    setFeedback(null);
    setResending(true);

    try {
      if (flow === 'operator' && !recoveryEmail.trim()) {
        setFeedback({ tone: 'error', message: 'Vui lòng nhập email đăng ký trước khi yêu cầu liên kết mới.' });
        return;
      }
      let user = getFirebaseAuth().currentUser;
      if (flow === 'operator' && recoveryEmail.trim() &&
          user?.email?.toLowerCase() !== recoveryEmail.trim().toLowerCase() && recoveryPassword) {
        user = (await signInWithEmailAndPassword(getFirebaseAuth(), recoveryEmail.trim(), recoveryPassword)).user;
      }
      if (!user || (flow === 'operator' && recoveryEmail.trim() &&
          user.email?.toLowerCase() !== recoveryEmail.trim().toLowerCase())) {
        setFeedback({
          tone: 'info',
          message: 'Phiên đăng ký đã hết hạn. Vui lòng đăng nhập để yêu cầu liên kết xác minh mới.',
        });
        return;
      }

      const actionCodeSettings = {
        url: `${window.location.origin}${verificationContinuePath({ flow: flow === 'operator' ? 'operator' : undefined, returnUrl })}`,
        handleCodeInApp: true,
      };

      await sendEmailVerification(user, actionCodeSettings);
      startCooldown();
      setFeedback({
        tone: 'success',
        message: 'Đã gửi liên kết xác minh mới tới email của bạn.',
      });
    } catch (err: unknown) {
      if (isTooManyRequestsError(err)) {
        startCooldown();
        setFeedback({
          tone: 'error',
          message: 'Bạn đã gửi lại quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.',
        });
        return;
      }
      setFeedback({
        tone: 'error',
        message: mapFirebaseAuthError(
          err,
          'Không thể gửi email xác minh. Vui lòng thử lại sau hoặc đăng nhập.',
        ),
      });
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="bg-brand-card rounded-3xl shadow-card-lg p-6 sm:p-8 md:p-10 border border-slate-100 text-center">
      {/* Icon Header */}
      <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-lightTeal text-brand-teal border border-brand-teal/20 shadow-sm">
        <span className="material-symbols-outlined text-3xl">mark_email_read</span>
      </div>

      <h2 className="text-2xl sm:text-3xl font-bold text-brand-navy tracking-tight mb-2">
        Kiểm tra email của bạn
      </h2>

      <p className="text-sm text-brand-textSecondary leading-relaxed max-w-sm mx-auto mb-4">
        {deliveryFailed
          ? 'Nhấn nút bên dưới để yêu cầu liên kết xác minh mới, sau đó kiểm tra hộp thư để kích hoạt tài khoản.'
          : 'Chúng tôi đã gửi liên kết xác minh tới email đăng ký. Vui lòng kiểm tra hộp thư và bấm vào liên kết để kích hoạt tài khoản.'}
      </p>

      {email ? (
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand-teal/20 bg-brand-lightTeal px-4 py-1.5 text-xs font-semibold text-brand-teal">
          <span className="material-symbols-outlined text-base">mail</span>
          <span>{email}</span>
        </div>
      ) : null}

      {feedback ? (
        <div className="mb-6 text-left">
          <FeedbackAlert tone={feedback.tone}>{feedback.message}</FeedbackAlert>
        </div>
      ) : null}

      <div className="space-y-3">
        {flow === 'operator' ? (
          <>
            <label className="block text-left text-sm font-semibold text-brand-navy">
              Email đăng ký
              <input type="email" autoComplete="email" value={recoveryEmail}
                onChange={(event) => setRecoveryEmail(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <label className="block text-left text-sm font-semibold text-brand-navy">
              Mật khẩu để khôi phục phiên đăng ký
              <input type="password" autoComplete="current-password" value={recoveryPassword}
                onChange={(event) => setRecoveryPassword(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
          </>
        ) : null}
        <button
          type="button"
          disabled={isOnCooldown || resending}
          aria-busy={resending}
          onClick={handleResendEmail}
          className="group w-full h-12 bg-brand-teal hover:bg-brand-brightTeal active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-btn transition-all duration-200 flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {resending ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
          ) : (
            <>
              <span>{isOnCooldown ? `Gửi lại email (${secondsLeft}s)` : 'Gửi lại email xác minh'}</span>
              <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
                send
              </span>
            </>
          )}
        </button>

        <Link
          href={withReturnUrl(ROUTES.signIn, returnUrl)}
          className="w-full h-12 bg-white hover:bg-slate-50 active:scale-[0.98] border border-[#DCE2DD] rounded-xl text-[#1E293B] font-medium text-sm flex items-center justify-center gap-2 transition-all duration-200 shadow-sm"
        >
          <span>Đến trang đăng nhập</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </Link>
      </div>
    </div>
  );
}

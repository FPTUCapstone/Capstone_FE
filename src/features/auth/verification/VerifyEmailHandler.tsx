'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { applyActionCode, checkActionCode } from 'firebase/auth';

import { getFirebaseAuth } from '@/lib/firebase';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { ROUTES } from '@/lib/routes';
import { withReturnUrl } from '@/features/auth/routing/returnUrl';
import { webVerifyEmail } from '@/lib/authApi';
import { mapFirebaseAuthError } from '@/lib/authErrorMapper';

interface VerifyEmailHandlerProps {
  mode?: string;
  oobCode?: string;
  flow?: string;
  /** TM-245: safe in-app page to return to after signing in. */
  returnUrl?: string;
  /** TM-252: opened by the "Continue" button of Firebase's hosted action page. */
  isContinueStep?: boolean;
}

export function VerifyEmailHandler({ mode, oobCode, returnUrl, isContinueStep = false }: VerifyEmailHandlerProps) {
  const isInitialValid = mode === 'verifyEmail' && Boolean(oobCode);
  // TM-245: Firebase's hosted action page applies the code itself, then its "Continue"
  // button opens `continueUrl` (/verify-email?step=continue) with no mode/oobCode. That is a
  // hand-off to sign-in, not a broken link. Sign-in confirms the verification with the
  // Backend. A partial or foreign Firebase link (mode or oobCode present) still fails.
  // Emails sent before TM-252 carry only returnUrl, so that alone still counts.
  const isHostedContinue = !mode && !oobCode && (isContinueStep || Boolean(returnUrl));
  const [status, setStatus] = useState<'verifying' | 'success' | 'incomplete' | 'continue' | 'error'>(
    isInitialValid ? 'verifying' : isHostedContinue ? 'continue' : 'error'
  );
  const [errorMessage, setErrorMessage] = useState(
    isInitialValid ? '' : 'Thiếu mã xác minh hoặc liên kết không hợp lệ.'
  );

  useEffect(() => {
    if (!isInitialValid || !oobCode) {
      return;
    }

    let isMounted = true;

    async function verify() {
      try {
        const auth = getFirebaseAuth();
        const actionCodeInfo = await checkActionCode(auth, oobCode as string);
        await applyActionCode(auth, oobCode as string);
        const currentUser = auth.currentUser;

        if (!currentUser) {
          if (isMounted) {
            setErrorMessage(
              'Email của bạn đã được xác minh, nhưng TripMate chưa thể kích hoạt tài khoản vì trình duyệt này không có phiên đăng ký. Vui lòng đăng nhập để hoàn tất kích hoạt.',
            );
            setStatus('incomplete');
          }
          return;
        }

        const verifiedEmail = actionCodeInfo.data.email;
        if (
          !verifiedEmail ||
          !currentUser.email ||
          currentUser.email.toLowerCase() !== verifiedEmail.toLowerCase()
        ) {
          if (isMounted) {
            setErrorMessage(
              'Liên kết xác minh không khớp với phiên đăng ký hiện tại. Vui lòng đăng nhập bằng email đã xác minh để hoàn tất kích hoạt.',
            );
            setStatus('incomplete');
          }
          return;
        }

        try {
          await currentUser.reload();
          const idToken = await currentUser.getIdToken(true);
          await webVerifyEmail(idToken);
        } catch {
          if (isMounted) {
            setErrorMessage(
              'Email đã được xác minh, nhưng TripMate chưa thể kích hoạt tài khoản. Vui lòng đăng nhập để hoàn tất kích hoạt.',
            );
            setStatus('incomplete');
          }
          return;
        }

        if (isMounted) {
          setStatus('success');
        }
      } catch (err: unknown) {
        if (isMounted) {
          setStatus('error');
          setErrorMessage(
            mapFirebaseAuthError(
              err,
              'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.',
            ),
          );
        }
      }
    }

    void verify();

    return () => {
      isMounted = false;
    };
  }, [isInitialValid, mode, oobCode]);

  if (status === 'verifying') {
    return (
      <div className="bg-brand-card rounded-3xl shadow-card-lg p-6 sm:p-8 md:p-10 border border-slate-100 text-center">
        <div className="mx-auto mb-6 h-12 w-12 animate-spin rounded-full border-4 border-brand-teal border-t-transparent" />
        <h2 className="text-2xl sm:text-3xl font-bold text-brand-navy tracking-tight mb-2">Đang xác minh email...</h2>
        <p className="text-sm text-brand-textSecondary leading-relaxed">
          Vui lòng chờ trong khi chúng tôi kiểm tra liên kết xác minh.
        </p>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="bg-brand-card rounded-3xl shadow-card-lg p-6 sm:p-8 md:p-10 border border-slate-100 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-lightTeal text-brand-teal border border-brand-teal/20 shadow-sm">
          <span className="material-symbols-outlined text-3xl">check_circle</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-brand-navy tracking-tight mb-2">
          Đã xác minh email!
        </h2>
        <p className="text-sm text-brand-textSecondary leading-relaxed max-w-sm mx-auto mb-8">
          Email của bạn đã được xác minh thành công. Vui lòng đăng nhập để kích hoạt tài khoản và bắt đầu hành trình cùng TripMate.
        </p>

        <Link
          href={withReturnUrl(ROUTES.signIn, returnUrl)}
          className="w-full h-12 bg-brand-teal hover:bg-brand-brightTeal active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-btn transition-all duration-200 flex items-center justify-center gap-2 group"
        >
          <span>Đến trang đăng nhập</span>
          <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5">arrow_forward</span>
        </Link>
      </div>
    );
  }

  if (status === 'continue') {
    return (
      <div className="bg-brand-card rounded-3xl shadow-card-lg p-6 sm:p-8 md:p-10 border border-slate-100 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-lightTeal text-brand-teal border border-brand-teal/20 shadow-sm">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">login</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-brand-navy tracking-tight mb-2">
          Tiếp tục đăng nhập
        </h2>
        <p className="text-sm text-brand-textSecondary leading-relaxed max-w-sm mx-auto mb-8">
          {returnUrl
            ? 'Nếu bạn vừa xác minh email trên trang xác nhận, hãy đăng nhập để TripMate kích hoạt tài khoản và đưa bạn quay lại trang đang xem.'
            : 'Nếu bạn vừa xác minh email trên trang xác nhận, hãy đăng nhập để tiếp tục sử dụng TripMate.'}
        </p>

        <Link
          href={withReturnUrl(ROUTES.signIn, returnUrl)}
          className="w-full h-12 bg-brand-teal hover:bg-brand-brightTeal active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-btn transition-all duration-200 flex items-center justify-center gap-2 group"
        >
          <span>Đến trang đăng nhập</span>
          <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5">arrow_forward</span>
        </Link>
      </div>
    );
  }

  if (status === 'incomplete') {
    return (
      <div className="bg-brand-card rounded-3xl shadow-card-lg p-6 sm:p-8 md:p-10 border border-slate-100 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 shadow-sm">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">warning</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-brand-navy tracking-tight mb-2">
          Xác minh chưa hoàn tất
        </h2>
        <p className="text-sm text-brand-textSecondary leading-relaxed max-w-sm mx-auto mb-4">{errorMessage}</p>

        <div className="mb-6 text-left">
          <FeedbackAlert tone="warning">
            Liên kết email đã được chấp nhận, nhưng TripMate chưa xác nhận được tài khoản.
          </FeedbackAlert>
        </div>

        <Link
          href={withReturnUrl(ROUTES.signIn, returnUrl)}
          className="w-full h-12 bg-brand-teal hover:bg-brand-brightTeal active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-btn transition-all duration-200 flex items-center justify-center gap-2 group"
        >
          <span>Đến trang đăng nhập</span>
          <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5">arrow_forward</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-brand-card rounded-3xl shadow-card-lg p-6 sm:p-8 md:p-10 border border-slate-100 text-center">
      <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 shadow-sm">
        <span className="material-symbols-outlined text-3xl">error</span>
      </div>
      <h2 className="text-2xl sm:text-3xl font-bold text-brand-navy tracking-tight mb-2">
        Xác minh thất bại
      </h2>
      <p className="text-sm text-brand-textSecondary leading-relaxed max-w-sm mx-auto mb-4">
        {errorMessage || 'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.'}
      </p>

      <div className="mb-6 text-left">
        <FeedbackAlert tone="error">
          Hãy yêu cầu email xác minh mới ở màn hình xác minh, hoặc đăng nhập nếu bạn đã xác minh tài khoản.
        </FeedbackAlert>
      </div>

      <div className="space-y-3">
        <Link
          href={withReturnUrl(ROUTES.signIn, returnUrl)}
          className="w-full h-12 bg-brand-teal hover:bg-brand-brightTeal active:scale-[0.98] text-white font-semibold text-base rounded-xl shadow-btn transition-all duration-200 flex items-center justify-center gap-2 group"
        >
          <span>Quay lại đăng nhập</span>
          <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5">arrow_forward</span>
        </Link>
        <Link
          href={withReturnUrl(ROUTES.register, returnUrl)}
          className="w-full h-12 bg-white hover:bg-slate-50 active:scale-[0.98] border border-[#DCE2DD] rounded-xl text-[#1E293B] font-medium text-sm flex items-center justify-center gap-2 transition-all duration-200 shadow-sm"
        >
          Quay lại đăng ký
        </Link>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthStorage } from '@/features/auth/session/authSession';
import { webLogout } from '@/lib/authApi';
import { ROUTES } from '@/lib/routes';

interface BecomePartnerDialogProps {
  open: boolean;
  onClose: () => void;
}

export function BecomePartnerDialog({ open, onClose }: BecomePartnerDialogProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !signingOut) {
        onClose();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, signingOut, onClose]);

  if (!open) return null;

  async function handleSignOutAndRegister() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await webLogout();
    } catch {
      // BR-13: always clear local session even if server-side sign-out fails.
    } finally {
      AuthStorage.clear();
      setSigningOut(false);
      onClose();
      router.push(ROUTES.partner.register);
      router.refresh();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="become-partner-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-[#0C2423]/60 backdrop-blur-xs"
        onClick={() => {
          if (!signingOut) onClose();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#DCE2DD] bg-white p-6 text-left text-[#1C2928] shadow-2xl">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F0EA] text-[#174B4A]">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              handshake
            </span>
          </div>
          <div>
            <h3
              id="become-partner-dialog-title"
              className="text-base font-extrabold text-[#1C2928]"
            >
              Đăng ký trở thành Đối tác TripMate
            </h3>
            <p className="text-xs font-medium text-[#5B6E69]">
              Yêu cầu tài khoản doanh nghiệp riêng
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#42524E]">
          Bạn đang đăng nhập bằng tài khoản <strong>Du khách (Traveler)</strong>. Để đăng ký trở
          thành Đơn vị điều hành tour (Tour Operator), vui lòng đăng xuất tài khoản hiện tại và nộp
          hồ sơ bằng email doanh nghiệp riêng.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={signingOut}
            onClick={onClose}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            Giữ nguyên tài khoản
          </button>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOutAndRegister()}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39] disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              logout
            </span>
            <span>{signingOut ? 'Đang chuyển hướng…' : 'Đăng xuất & Đăng ký đối tác'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

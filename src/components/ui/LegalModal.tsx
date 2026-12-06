'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface LegalModalProps {
  size?: 'default' | 'wide';
  showDismissAction?: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function LegalModal({ onClose, title, children, showDismissAction = true, size = 'default' }: LegalModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const handleClose = useCallback(() => onClose(), [onClose]);

  useLayoutEffect(() => {
    const previouslyFocused = document.activeElement;
    const firstControl = dialogRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    firstControl?.focus();

    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const controls = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      if (controls.length === 0) return;

      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [handleClose]);

  // Prevent body scroll while open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div ref={dialogRef} className={`relative flex w-full flex-col rounded-2xl bg-white shadow-2xl ${size === 'wide' ? 'max-h-[90dvh] max-w-4xl' : 'max-h-[80vh] max-w-lg'}`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e2e5ea] px-6 py-4">
          <h2 id="legal-modal-title" className="text-base font-extrabold text-[#1C2928]">
            {title}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-[#5B6E69] hover:bg-[#DCE2DD] hover:text-[#1C2928]"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto px-6 py-5 text-sm leading-relaxed text-[#5B6E69]">
          {children}
        </div>

        {/* Footer */}
        {showDismissAction && <div className="border-t border-[#e2e5ea] px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            className="w-full rounded-xl bg-[#103B39] px-5 py-3 text-sm font-bold text-white hover:bg-[#174B4A]"
          >
            Tôi đã hiểu
          </button>
        </div>}
      </div>
    </div>
  );
}

// ─── Content Components ───────────────────────────────────────────────────────

export function TermsContent() {
  return (
    <>
      <p className="mb-4 text-xs text-[#5B6E69]">Cập nhật lần cuối: tháng 9/2026</p>

      <h3 className="mb-2 font-bold text-[#1C2928]">1. Chấp nhận điều khoản</h3>
      <p className="mb-4">
        Khi tạo tài khoản TripMate, bạn đồng ý với Điều khoản dịch vụ này. Nếu không đồng ý, bạn không được sử dụng dịch vụ.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">2. Trách nhiệm đối với tài khoản</h3>
      <p className="mb-4">
        Bạn có trách nhiệm bảo mật thông tin đăng nhập. Bạn phải cung cấp thông tin chính xác khi đăng ký. Bạn không được đăng ký thay người khác khi chưa được họ đồng ý.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">3. Phạm vi sử dụng được phép</h3>
      <p className="mb-4">
        TripMate dành cho việc lập kế hoạch du lịch cá nhân. Nghiêm cấm sử dụng cho mục đích thương mại, thu thập dữ liệu hoặc truy cập tự động khi chưa được cho phép bằng văn bản.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">4. Sở hữu trí tuệ</h3>
      <p className="mb-4">
        Mọi nội dung, thương hiệu và phần mềm trên TripMate thuộc sở hữu của TripMate hoặc bên cấp phép. Nội dung do bạn đăng tải vẫn thuộc về bạn; bạn cấp cho TripMate quyền hiển thị có giới hạn trong phạm vi dịch vụ.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">5. Chấm dứt</h3>
      <p className="mb-4">
        TripMate có quyền tạm khóa hoặc chấm dứt tài khoản vi phạm các điều khoản này.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">6. Giới hạn trách nhiệm</h3>
      <p>
        TripMate được cung cấp theo nguyên trạng. Chúng tôi không chịu trách nhiệm đối với thiệt hại gián tiếp, ngẫu nhiên hoặc hệ quả phát sinh từ việc bạn sử dụng dịch vụ.
      </p>
    </>
  );
}

export function PrivacyContent() {
  return (
    <>
      <p className="mb-4 text-xs text-[#5B6E69]">Cập nhật lần cuối: tháng 9/2026</p>

      <h3 className="mb-2 font-bold text-[#1C2928]">1. Thông tin chúng tôi thu thập</h3>
      <p className="mb-4">
        Khi đăng ký, chúng tôi thu thập họ tên, email và số điện thoại (không bắt buộc). Chúng tôi cũng thu thập dữ liệu sử dụng và thông tin thiết bị để cải thiện dịch vụ.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">2. Cách chúng tôi sử dụng thông tin</h3>
      <p className="mb-4">
        Thông tin của bạn được dùng để tạo và quản lý tài khoản, gửi mã xác minh và cung cấp dịch vụ TripMate. Chúng tôi không bán dữ liệu cá nhân của bạn cho bên thứ ba.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">3. Lưu trữ và bảo mật dữ liệu</h3>
      <p className="mb-4">
        Mật khẩu được băm bằng thuật toán tiêu chuẩn (Argon2/BCrypt). Mã xác minh được lưu dưới dạng mã hóa với thời hạn ngắn. Toàn bộ dữ liệu truyền đi đều dùng HTTPS.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">4. Dịch vụ của bên thứ ba</h3>
      <p className="mb-4">
        Chúng tôi dùng Firebase Authentication và Google Sign-In để xác thực danh tính an toàn. Khi dùng các dịch vụ này, chính sách quyền riêng tư của Google cũng được áp dụng.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">5. Quyền của bạn</h3>
      <p>
        Bạn có thể liên hệ để yêu cầu truy cập, chỉnh sửa hoặc xóa dữ liệu cá nhân. Khi xóa tài khoản, mọi thông tin cá nhân liên quan sẽ bị xóa trong vòng 30 ngày.
      </p>

      <h3 className="mb-2 font-bold text-[#1C2928]">6. Liên hệ</h3>
      <p>
        Mọi thắc mắc về quyền riêng tư, vui lòng liên hệ{' '}
        <a href="mailto:privacy@tripmate.io" className="font-bold text-[#174B4A] underline">
          privacy@tripmate.io
        </a>
        .
      </p>
    </>
  );
}

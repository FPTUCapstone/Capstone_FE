'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ActionButton } from '@/components/ui/ActionButton';
import { PrivacyContent, TermsContent } from '@/components/ui/LegalModal';
import { ROUTES } from '@/lib/routes';

interface GoogleConsentModalProps {
  onCancel: () => void;
  onAgree: () => void;
}

export function GoogleConsentModal({ onCancel, onAgree }: GoogleConsentModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [content, setContent] = useState<'consent' | 'terms' | 'privacy'>('consent');
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby="google-consent-title"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}
      className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-6 text-sm text-[#5B6E69] shadow-xl backdrop:bg-black/40">
      <h2 id="google-consent-title" className="mb-4 text-lg font-bold text-[#1C2928]">
        {content === 'terms' ? 'Điều khoản dịch vụ' : content === 'privacy' ? 'Chính sách bảo mật' : 'Tiếp tục với Google'}
      </h2>
      {content === 'terms' ? <TermsContent /> : content === 'privacy' ? <PrivacyContent /> : (
        <>
          <p>Nếu email Google của bạn chưa có trên TripMate, tiếp tục sẽ tạo tài khoản Du khách, không phải tài khoản Đơn vị tổ chức tour.</p>
          <p className="mt-3">Khi tiếp tục, bạn đồng ý với{' '}
            <a href="#google-terms" className="font-semibold text-[#103B39] underline" onClick={(event) => { event.preventDefault(); setContent('terms'); }}>Điều khoản dịch vụ</a>{' '}và{' '}
            <a href="#google-privacy" className="font-semibold text-[#103B39] underline" onClick={(event) => { event.preventDefault(); setContent('privacy'); }}>Chính sách bảo mật</a> của chúng tôi.
          </p>
          <div className="mt-5 space-y-3">
            <ActionButton type="button" variant="teal" className="w-full" onClick={onAgree}>Đồng ý và tiếp tục với Google</ActionButton>
            <p className="text-center text-xs text-[#5B6E69]">
              Muốn đăng ký làm Đơn vị tổ chức tour?{' '}
              <Link href={ROUTES.register} onClick={onCancel} className="font-semibold text-[#103B39] underline">
                Chọn loại tài khoản
              </Link>
            </p>
          </div>
        </>
      )}
      {content !== 'consent' ? <ActionButton type="button" variant="outline" className="mt-4 w-full" onClick={() => setContent('consent')}>Quay lại</ActionButton> : null}
      <ActionButton type="button" variant="outline" className="mt-3 w-full" onClick={onCancel}>Hủy</ActionButton>
    </dialog>
  );
}

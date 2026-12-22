'use client';

import { errorText } from '@/lib/vietnameseText';
import { useEffect, useState } from 'react';
import type {
  OperatorProfileDto,
  OperatorProfileValidationErrors,
  UpdateOperatorProfilePayload,
} from '../types/operatorProfile';
import { OPERATOR_PROFILE_MESSAGES } from '../types/operatorProfile';
import {
  OperatorProfileValidationError,
  updateOperatorProfile,
  validateOperatorProfile,
} from '../services/operatorProfileService';
import { OperatorLogoUpload } from './OperatorLogoUpload';

interface OperatorProfileViewProps {
  initialProfile: OperatorProfileDto;
  isDemo?: boolean;
  onProfileUpdated?: (updated: OperatorProfileDto) => void;
}

export function OperatorProfileView({
  initialProfile,
  isDemo = false,
  onProfileUpdated,
}: OperatorProfileViewProps) {
  const [savedBaseline, setSavedBaseline] = useState<OperatorProfileDto>(initialProfile);
  const [businessName, setBusinessName] = useState(initialProfile.businessName || '');
  const [businessDescription, setBusinessDescription] = useState(
    initialProfile.businessDescription || ''
  );
  const [businessAddress, setBusinessAddress] = useState(initialProfile.businessAddress || '');
  const [contactPhone, setContactPhone] = useState(initialProfile.contactPhone || '');
  const [contactEmail, setContactEmail] = useState(initialProfile.contactEmail || '');
  const [website, setWebsite] = useState(initialProfile.website || '');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(
    initialProfile.logoUrl || null
  );
  const [removeLogo, setRemoveLogo] = useState(false);

  const [errors, setErrors] = useState<OperatorProfileValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [serverErrorMessage, setServerErrorMessage] = useState<string | null>(null);

  const canEdit = !submitting;

  const isDirty =
    businessName !== (savedBaseline.businessName || '') ||
    businessDescription !== (savedBaseline.businessDescription || '') ||
    businessAddress !== (savedBaseline.businessAddress || '') ||
    contactPhone !== (savedBaseline.contactPhone || '') ||
    contactEmail !== (savedBaseline.contactEmail || '') ||
    website !== (savedBaseline.website || '') ||
    logoFile !== null ||
    removeLogo;

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const handleLinkClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.target === '_blank' || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) {
        return;
      }
      if (!window.confirm('Thay đổi hồ sơ doanh nghiệp chưa được lưu. Bạn muốn rời trang?')) {
        event.preventDefault();
        event.stopPropagation();
        link.blur();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleLinkClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleLinkClick, true);
    };
  }, [isDirty]);

  const handleLogoChange = (file: File | null, previewUrl: string | null) => {
    if (!canEdit) return;
    setLogoFile(file);
    setLogoPreviewUrl(previewUrl);
    if (file) {
      setRemoveLogo(false);
    }
    if (errors.logo || errors.removeLogo) {
      setErrors((prev) => ({ ...prev, logo: undefined, removeLogo: undefined }));
    }
  };

  const handleRemoveLogo = () => {
    if (!canEdit) return;
    setLogoFile(null);
    setLogoPreviewUrl(null);
    setRemoveLogo(true);
    if (errors.logo || errors.removeLogo) {
      setErrors((prev) => ({ ...prev, logo: undefined, removeLogo: undefined }));
    }
  };

  const handleCancel = () => {
    if (!canEdit) return;
    setBusinessName(savedBaseline.businessName || '');
    setBusinessDescription(savedBaseline.businessDescription || '');
    setBusinessAddress(savedBaseline.businessAddress || '');
    setContactPhone(savedBaseline.contactPhone || '');
    setContactEmail(savedBaseline.contactEmail || '');
    setWebsite(savedBaseline.website || '');
    setLogoFile(null);
    setLogoPreviewUrl(savedBaseline.logoUrl || null);
    setRemoveLogo(false);
    setErrors({});
    setSaveSuccessMessage(null);
    setServerErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSaveSuccessMessage(null);
    setServerErrorMessage(null);

    const payload: UpdateOperatorProfilePayload = {
      businessName: businessName.trim(),
      businessDescription: businessDescription.trim(),
      businessAddress: businessAddress.trim(),
      contactPhone: contactPhone.trim(),
      contactEmail: contactEmail.trim(),
      website: website.trim(),
      logoFile,
      logoPreviewUrl,
      removeLogo: logoFile ? false : removeLogo,
    };

    const validationErrors = validateOperatorProfile(payload);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstInvalidId = Object.keys(validationErrors)[0];
      const el = document.getElementById(`field-${firstInvalidId}`);
      if (el) el.focus();
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const result = await updateOperatorProfile(payload, {
        allowDemo: isDemo,
        currentProfile: initialProfile,
      });

      if (result.status === 'SUCCESS' && result.profile) {
        const next = result.profile;
        setSavedBaseline(next);
        setBusinessName(next.businessName || '');
        setBusinessDescription(next.businessDescription || '');
        setBusinessAddress(next.businessAddress || '');
        setContactPhone(next.contactPhone || '');
        setContactEmail(next.contactEmail || '');
        setWebsite(next.website || '');
        setLogoFile(null);
        setRemoveLogo(false);
        setLogoPreviewUrl(next.logoUrl || null);
        setSaveSuccessMessage(result.message || OPERATOR_PROFILE_MESSAGES.UPDATE_SUCCESS);
        if (onProfileUpdated) onProfileUpdated(next);
      }
    } catch (err) {
      if (err instanceof OperatorProfileValidationError) {
        setErrors(err.errors);
        const firstInvalidId = Object.keys(err.errors)[0];
        const el = document.getElementById(`field-${firstInvalidId}`);
        if (el) el.focus();
      } else {
        setServerErrorMessage(
          errorText(err, OPERATOR_PROFILE_MESSAGES.SYSTEM_FAILURE)
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6 pb-20">
      {/* Top Banner Notifications */}
      {isDemo && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600" aria-hidden="true">
              preview
            </span>
            <span>
              <strong>Bản xem trước DEMO:</strong> Đang xem hồ sơ doanh nghiệp mẫu ({initialProfile.businessName}).
            </span>
          </div>
          <span className="rounded bg-amber-200 px-2 py-0.5 font-bold uppercase text-[10px] text-amber-800">
            CHỈ DÙNG THỬ
          </span>
        </div>
      )}

      {/* Success Notification */}
      {saveSuccessMessage && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-emerald-600" aria-hidden="true">
              check_circle
            </span>
            <span>{saveSuccessMessage}</span>
          </div>
        </div>
      )}

      {/* Error Notification */}
      {serverErrorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-rose-600" aria-hidden="true">
              error
            </span>
            <span>{serverErrorMessage}</span>
          </div>
        </div>
      )}

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Column (2/3 width on desktop): Company Information Form */}
        <div className="space-y-6 lg:col-span-2">
          <section
            aria-labelledby="section-company-info"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 id="section-company-info" className="text-base font-extrabold text-[#1C2928]">
                  Thông tin doanh nghiệp
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tên doanh nghiệp và thông tin liên hệ được hiển thị trên các trang chi tiết tour; các thông tin khác dùng để quản lý hồ sơ đối tác.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {/* Business Name (Required) */}
              <div>
                <label
                  htmlFor="field-businessName"
                  className="block text-xs font-bold text-[#1C2928]"
                >
                  Tên doanh nghiệp lữ hành <span className="text-rose-600">*</span>
                </label>
                <input
                  id="field-businessName"
                  type="text"
                  required
                  maxLength={200}
                  value={businessName}
                  onChange={(e) => {
                    if (!canEdit) return;
                    setBusinessName(e.target.value);
                    if (errors.businessName) {
                      setErrors((prev) => ({ ...prev, businessName: undefined }));
                    }
                  }}
                  disabled={!canEdit}
                  placeholder="Ví dụ: Han River Travel Co., Ltd"
                  aria-invalid={Boolean(errors.businessName)}
                  aria-describedby={errors.businessName ? 'err-businessName' : undefined}
                  className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                    errors.businessName
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#174B4A]'
                  }`}
                />
                {errors.businessName && (
                  <p id="err-businessName" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                    {errors.businessName}
                  </p>
                )}
              </div>

              {/* Grid 2 Columns: Contact Email & Contact Phone */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="field-contactEmail"
                    className="block text-xs font-bold text-[#1C2928]"
                  >
                    Email liên hệ công việc
                  </label>
                  <input
                    id="field-contactEmail"
                    type="email"
                    maxLength={200}
                    value={contactEmail}
                    onChange={(e) => {
                      if (!canEdit) return;
                      setContactEmail(e.target.value);
                      if (errors.contactEmail) {
                        setErrors((prev) => ({ ...prev, contactEmail: undefined }));
                      }
                    }}
                    disabled={!canEdit}
                    placeholder="contact@hanrivertravel.vn"
                    aria-invalid={Boolean(errors.contactEmail)}
                    aria-describedby={errors.contactEmail ? 'err-contactEmail' : undefined}
                    className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                      errors.contactEmail
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-300 focus:border-[#174B4A]'
                    }`}
                  />
                  {errors.contactEmail && (
                    <p id="err-contactEmail" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                      {errors.contactEmail}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="field-contactPhone"
                    className="block text-xs font-bold text-[#1C2928]"
                  >
                    Số điện thoại liên hệ
                  </label>
                  <input
                    id="field-contactPhone"
                    type="tel"
                    maxLength={10}
                    value={contactPhone}
                    onChange={(e) => {
                      if (!canEdit) return;
                      setContactPhone(e.target.value);
                      if (errors.contactPhone) {
                        setErrors((prev) => ({ ...prev, contactPhone: undefined }));
                      }
                    }}
                    disabled={!canEdit}
                    placeholder="0905388123"
                    aria-invalid={Boolean(errors.contactPhone)}
                    aria-describedby={errors.contactPhone ? 'err-contactPhone' : undefined}
                    className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                      errors.contactPhone
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-300 focus:border-[#174B4A]'
                    }`}
                  />
                  {errors.contactPhone && (
                    <p id="err-contactPhone" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                      {errors.contactPhone}
                    </p>
                  )}
                </div>
              </div>

              {/* Head office address */}
              <div>
                <label
                  htmlFor="field-businessAddress"
                  className="block text-xs font-bold text-[#1C2928]"
                >
                  Địa chỉ trụ sở chính
                </label>
                <input
                  id="field-businessAddress"
                  type="text"
                  maxLength={300}
                  value={businessAddress}
                  onChange={(e) => {
                    if (!canEdit) return;
                    setBusinessAddress(e.target.value);
                    if (errors.businessAddress) {
                      setErrors((prev) => ({ ...prev, businessAddress: undefined }));
                    }
                  }}
                  disabled={!canEdit}
                  placeholder="02 Nguyễn Văn Linh, Hải Châu, Đà Nẵng"
                  aria-invalid={Boolean(errors.businessAddress)}
                  aria-describedby={errors.businessAddress ? 'err-businessAddress' : undefined}
                  className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                    errors.businessAddress
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#174B4A]'
                  }`}
                />
                {errors.businessAddress && (
                  <p id="err-businessAddress" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                    {errors.businessAddress}
                  </p>
                )}
              </div>

              {/* Website */}
              <div>
                <label
                  htmlFor="field-website"
                  className="block text-xs font-bold text-[#1C2928]"
                >
                  Website chính thức
                </label>
                <input
                  id="field-website"
                  type="url"
                  maxLength={300}
                  value={website}
                  onChange={(e) => {
                    if (!canEdit) return;
                    setWebsite(e.target.value);
                    if (errors.website) {
                      setErrors((prev) => ({ ...prev, website: undefined }));
                    }
                  }}
                  disabled={!canEdit}
                  placeholder="https://hanrivertravel.vn"
                  aria-invalid={Boolean(errors.website)}
                  aria-describedby={errors.website ? 'err-website' : undefined}
                  className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                    errors.website
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#174B4A]'
                  }`}
                />
                {errors.website && (
                  <p id="err-website" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                    {errors.website}
                  </p>
                )}
              </div>

              {/* Company description */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="field-businessDescription"
                    className="block text-xs font-bold text-[#1C2928]"
                  >
                    Mô tả giới thiệu doanh nghiệp
                  </label>
                  <span className="text-xs font-semibold text-slate-400">
                    {businessDescription.trim().length}/2000 ký tự
                  </span>
                </div>
                <textarea
                  id="field-businessDescription"
                  rows={4}
                  maxLength={2000}
                  value={businessDescription}
                  onChange={(e) => {
                    if (!canEdit) return;
                    setBusinessDescription(e.target.value);
                    if (errors.businessDescription) {
                      setErrors((prev) => ({ ...prev, businessDescription: undefined }));
                    }
                  }}
                  disabled={!canEdit}
                  placeholder="Giới thiệu kinh nghiệm, lĩnh vực thế mạnh và cam kết chất lượng tour của doanh nghiệp..."
                  aria-invalid={Boolean(errors.businessDescription)}
                  aria-describedby={errors.businessDescription ? 'err-businessDescription' : undefined}
                  className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                    errors.businessDescription
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#174B4A]'
                  }`}
                />
                {errors.businessDescription && (
                  <p id="err-businessDescription" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                    {errors.businessDescription}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Secondary Column (1/3 width on desktop): Logo & Read-Only Legal Identity */}
        <div className="space-y-6">
          <OperatorLogoUpload
            logoUrl={logoPreviewUrl || undefined}
            onLogoChange={handleLogoChange}
            onRemoveLogo={handleRemoveLogo}
            disabled={!canEdit}
            isDemo={isDemo}
            error={errors.logo || errors.removeLogo}
          />

          <section
            aria-labelledby="section-legal-docs"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="section-legal-docs" className="text-sm font-extrabold text-[#1C2928]">
                Thông tin pháp lý & Tài khoản
              </h3>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                Cố định
              </span>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-50 pb-2">
                <span className="text-slate-500">Số GPKD lữ hành:</span>
                <span className="font-mono font-bold text-[#1C2928]">
                  {initialProfile.businessLicenceNumber || (
                    <span className="italic text-slate-400 font-sans">Chưa có dữ liệu</span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-50 pb-2">
                <span className="text-slate-500">Mã số thuế:</span>
                <span className="font-mono font-bold text-[#1C2928]">
                  {initialProfile.taxCode || (
                    <span className="italic text-slate-400 font-sans">Chưa có dữ liệu</span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-50 pb-2">
                <span className="text-slate-500">Trạng thái đối tác:</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  {initialProfile.approvalStatus === 'Approved'
                    ? 'Đã duyệt (Hoạt động)'
                    : initialProfile.approvalStatus}
                </span>
              </div>

              <div className="flex flex-col gap-1 border-b border-slate-50 pb-2">
                <span className="text-slate-500">Email tài khoản đăng nhập:</span>
                <span className="font-medium text-slate-700 break-all">
                  {initialProfile.accountEmail || (
                    <span className="italic text-slate-400">Không có dữ liệu</span>
                  )}
                </span>
              </div>
            </div>

            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600 border border-slate-100">
              <span className="font-bold text-[#1C2928]">Lưu ý:</span> Số giấy phép kinh doanh và mã số thuế là duy nhất và không thể chỉnh sửa qua chức năng này. Các thay đổi pháp lý cần xác minh lại phải tuân theo quy trình và quy tắc nghiệp vụ tương ứng của TripMate.
            </p>
          </section>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <button
          type="button"
          onClick={handleCancel}
          disabled={!canEdit}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Hủy
        </button>

        <button
          type="submit"
          disabled={!canEdit}
          className="w-full sm:w-auto text-center rounded-xl bg-[#174B4A] px-6 py-2.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#103B39] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Đang lưu...' : 'Lưu thông tin'}
        </button>
      </div>
    </form>
  );
}

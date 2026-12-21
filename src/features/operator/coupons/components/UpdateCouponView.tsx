'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  CouponDto,
  EligibleTourDto,
  UpdateCouponPayload,
} from '../types/couponLifecycle';
import { resolveCouponReturnUrl } from '../routes';
import {
  activateCoupon,
  deactivateCoupon,
  deriveCouponTemporalStatus,
  isCouponExpired,
  getOperatorCouponById,
  updateCoupon,
  validateUpdateCoupon,
} from '../services/operatorCouponService';
import { OperatorCouponStatusBadge } from './OperatorCouponStatusBadge';
import { DeactivateCouponDialog } from './DeactivateCouponDialog';
import { couponVi } from '../resources/vi';
import { toVietnamDateTimeInput, vietnamDateTimeToUtc } from '../services/couponDateTime';

interface UpdateCouponViewProps {
  initialCoupon: CouponDto;
  eligibleTours: EligibleTourDto[];
  currentUserId?: number | string;
}

function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const dateOnly = dateStr.split('T')[0];
  const parts = dateOnly.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
}

export function UpdateCouponView({
  initialCoupon,
  eligibleTours,
  currentUserId,
}: UpdateCouponViewProps) {
  const searchParams = useSearchParams();
  const returnUrl = resolveCouponReturnUrl(searchParams?.get('returnUrl'));
  const validToInputRef = useRef<HTMLInputElement>(null);

  const [coupon, setCoupon] = useState<CouponDto>(initialCoupon);
  const [now] = useState(() => Date.now());

  // Form states
  const [name, setName] = useState(coupon.name);
  const [discountValue, setDiscountValue] = useState<string>(String(coupon.discountValue));
  const [maxDiscountAmount, setMaxDiscountAmount] = useState<string>(
    coupon.maxDiscountAmount !== undefined && coupon.maxDiscountAmount !== null
      ? String(coupon.maxDiscountAmount)
      : ''
  );
  const [minSpend, setMinSpend] = useState<string>(
    coupon.minSpend !== undefined && coupon.minSpend !== null ? String(coupon.minSpend) : ''
  );
  const [usageLimit, setUsageLimit] = useState<string>(coupon.usageLimit === null ? '' : String(coupon.usageLimit));
  const [usageUnlimited, setUsageUnlimited] = useState(coupon.usageLimit === null);
  const [usageLimitPerTraveler, setUsageLimitPerTraveler] = useState<string>(
    coupon.usageLimitPerTraveler ? String(coupon.usageLimitPerTraveler) : ''
  );
  const [perUserUnlimited, setPerUserUnlimited] = useState(coupon.usageLimitPerTraveler == null);
  const [validFrom, setValidFrom] = useState(coupon.validFromUtc ? toVietnamDateTimeInput(coupon.validFromUtc) : coupon.validFrom);
  const [validTo, setValidTo] = useState(coupon.validToUtc ? toVietnamDateTimeInput(coupon.validToUtc) : coupon.validTo);

  // Scope + tour search
  const [appliesToAllTours, setAppliesToAllTours] = useState(coupon.appliesToAllTours);
  const [selectedTourIds, setSelectedTourIds] = useState<string[]>(coupon.appliedTourIds || []);
  const [tourQuery, setTourQuery] = useState('');

  // Validation & feedback
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [serverNotice, setServerNotice] = useState<{
    tone: 'error' | 'success' | 'pending';
    message: string;
  } | null>(null);

  // Status Dialog (CR-05)
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<'deactivate' | 'activate'>('deactivate');
  const [dialogLoading, setDialogLoading] = useState(false);

  const toggleTourSelection = (tourId: string) => {
    setSelectedTourIds((prev) =>
      prev.includes(tourId) ? prev.filter((id) => id !== tourId) : [...prev, tourId]
    );
  };

  const handleSelectAllTours = () => {
    setAppliesToAllTours(false);
    setSelectedTourIds(eligibleTours.map((t) => t.id));
  };

  const handleClearTours = () => {
    setAppliesToAllTours(false);
    setSelectedTourIds([]);
  };

  const focusValidTo = () => {
    validToInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    validToInputRef.current?.focus();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setServerNotice(null);

    const fromUtc = coupon.validFromUtc
      ? validFrom === toVietnamDateTimeInput(coupon.validFromUtc)
        ? coupon.validFromUtc
        : vietnamDateTimeToUtc(validFrom)
      : validFrom;
    const toUtc = coupon.validToUtc
      ? validTo === toVietnamDateTimeInput(coupon.validToUtc)
        ? coupon.validToUtc
        : vietnamDateTimeToUtc(validTo)
      : validTo;
    if (!fromUtc || !toUtc) {
      setErrors({ validTo: couponVi.errors.invalidVietnamDateTime });
      return;
    }

    const payload: UpdateCouponPayload = {
      name: name.trim(),
      discountType: coupon.discountType,
      discountValue: discountValue.trim() !== '' ? Number(discountValue) : 0,
      maxDiscountAmount: maxDiscountAmount.trim() !== '' ? Number(maxDiscountAmount) : null,
      minSpend: minSpend.trim() !== '' ? Number(minSpend) : null,
      usageLimit: usageUnlimited ? null : usageLimit.trim() !== '' ? Number(usageLimit) : 0,
      usageLimitPerTraveler:
        perUserUnlimited ? null : usageLimitPerTraveler.trim() !== '' ? Number(usageLimitPerTraveler) : 0,
      validFrom: fromUtc,
      validTo: toUtc,
      appliesToAllTours,
      appliedTourIds: appliesToAllTours ? [] : selectedTourIds,
    };

    const ownedTourIds = eligibleTours.map((t) => t.id);
    const clientErrors = validateUpdateCoupon(coupon, payload, { ownedTourIds });

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      const res = await updateCoupon(coupon.id, payload, {
        currentUserId,
        eligibleTourIds: eligibleTours.map((tour) => tour.id),
      });

      if (res.status === 'SUCCESS' && res.data) {
        setConflict(false);
        setCoupon(res.data);
        setName(res.data.name);
        setDiscountValue(String(res.data.discountValue));
        setMaxDiscountAmount(res.data.maxDiscountAmount == null ? '' : String(res.data.maxDiscountAmount));
        setMinSpend(res.data.minSpend == null ? '' : String(res.data.minSpend));
        setUsageLimit(res.data.usageLimit == null ? '' : String(res.data.usageLimit));
        setUsageUnlimited(res.data.usageLimit === null);
        setUsageLimitPerTraveler(res.data.usageLimitPerTraveler == null ? '' : String(res.data.usageLimitPerTraveler));
        setPerUserUnlimited(res.data.usageLimitPerTraveler == null);
        setValidFrom(res.data.validFromUtc ? toVietnamDateTimeInput(res.data.validFromUtc) : res.data.validFrom);
        setValidTo(res.data.validToUtc ? toVietnamDateTimeInput(res.data.validToUtc) : res.data.validTo);
        setSelectedTourIds(res.data.appliedTourIds);
        setServerNotice({
          tone: 'success',
          message:
            coupon.status === 'Expired' && res.data.status === 'Inactive'
              ? couponVi.update.notices.expiredExtension
              : res.message || couponVi.update.notices.success,
        });
      } else if (res.status === 'VALIDATION_ERROR' && res.errors) {
        setErrors(res.errors);
        setServerNotice({
          tone: 'error',
          message: res.message || couponVi.update.notices.genericError,
        });
      } else {
        setConflict(res.status === 'CONFLICT');
        setServerNotice({
          tone: 'error',
          message: res.message || couponVi.update.notices.genericError,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReloadAfterConflict = async () => {
    const result = await getOperatorCouponById(coupon.id, { currentUserId });
    if (result.status !== 'SUCCESS' || !result.data) {
      setServerNotice({ tone: 'error', message: result.message || couponVi.update.notices.genericError });
      return;
    }
    const latest = result.data;
    setCoupon(latest);
    setName(latest.name);
    setDiscountValue(String(latest.discountValue));
    setMaxDiscountAmount(latest.maxDiscountAmount == null ? '' : String(latest.maxDiscountAmount));
    setMinSpend(latest.minSpend == null ? '' : String(latest.minSpend));
    setUsageLimit(latest.usageLimit == null ? '' : String(latest.usageLimit));
    setUsageUnlimited(latest.usageLimit === null);
    setUsageLimitPerTraveler(latest.usageLimitPerTraveler == null ? '' : String(latest.usageLimitPerTraveler));
    setPerUserUnlimited(latest.usageLimitPerTraveler == null);
    setValidFrom(latest.validFromUtc ? toVietnamDateTimeInput(latest.validFromUtc) : latest.validFrom);
    setValidTo(latest.validToUtc ? toVietnamDateTimeInput(latest.validToUtc) : latest.validTo);
    setSelectedTourIds(latest.appliedTourIds);
    setErrors({});
    setConflict(false);
    setServerNotice(null);
  };

  const handleConfirmStatusChange = async () => {
    setDialogLoading(true);
    try {
      const fn = dialogAction === 'deactivate' ? deactivateCoupon : activateCoupon;
      const res = await fn(coupon.id, {
        currentUserId,
      });

      if (res.status === 'SUCCESS' && res.data) {
        setCoupon(res.data);
        setDialogOpen(false);
        setServerNotice({
          tone: 'success',
          message: res.message || couponVi.update.notices.statusSuccess,
        });
      } else {
        setDialogOpen(false);
        setServerNotice({
          tone: 'error',
          message: res.message || couponVi.update.notices.genericError,
        });
      }
    } finally {
      setDialogLoading(false);
    }
  };

  const parsedLimit = usageUnlimited || usageLimit.trim() === '' ? null : Number(usageLimit);
  const remainingUsages =
    parsedLimit === null || !Number.isFinite(parsedLimit)
      ? null
      : Math.max(0, parsedLimit - coupon.usageCount);
  const usagePct =
    parsedLimit && parsedLimit > 0
      ? Math.min(100, Math.round((coupon.usageCount / parsedLimit) * 100))
      : 0;

  const expired = coupon.validToUtc ? Date.parse(coupon.validToUtc) <= now : isCouponExpired(coupon.validTo);
  const exhausted = coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit;
  const effectiveStatus = coupon.validFromUtc ? coupon.status : deriveCouponTemporalStatus(coupon);
  const startPassed = Boolean(coupon.validFromUtc && Date.parse(coupon.validFromUtc) <= now);

  const visibleTours = useMemo(() => {
    const q = tourQuery.trim().toLowerCase();
    if (!q) return eligibleTours;
    return eligibleTours.filter((t) =>
      `${t.title} ${t.destination ?? ''} ${t.tourCode}`.toLowerCase().includes(q)
    );
  }, [eligibleTours, tourQuery]);

  const numericDiscount = discountValue.trim() !== '' ? Number(discountValue) : 0;
  const numericCap = maxDiscountAmount.trim() !== '' ? Number(maxDiscountAmount) : null;
  const numericMinSpend = minSpend.trim() !== '' ? Number(minSpend) : 0;
  const discountHeadline =
    coupon.discountType === 'Percentage'
      ? `Giảm ${Number.isFinite(numericDiscount) ? numericDiscount : 0}%${
          numericCap && Number.isFinite(numericCap) ? ` · Tối đa ${formatCurrency(numericCap)}` : ''
        }`
      : `Giảm ${formatCurrency(Number.isFinite(numericDiscount) ? numericDiscount : 0)}`;

  const selectedScopeCount = appliesToAllTours ? eligibleTours.length : selectedTourIds.length;
  const discountTypeShort =
    coupon.discountType === 'Percentage'
      ? couponVi.create.fields.discountTypePercentage
      : couponVi.create.fields.discountTypeFlat;

  return (
    <div className="space-y-5 pb-24">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={returnUrl}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE2DD] bg-white text-[#1C2928] hover:bg-[#E8F0EA] transition"
            aria-label={couponVi.update.backAria}
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold text-[#1C2928] sm:text-2xl">
                {couponVi.update.title.replace('{code}', coupon.couponCode)}
              </h1>
              <OperatorCouponStatusBadge status={effectiveStatus} />
            </div>
            <p className="text-xs text-[#5B6E69]">{couponVi.update.subtitle}</p>
          </div>
        </div>

        {/* Top-Right Status Action */}
        {expired ? (
          <button
            type="button"
            onClick={focusValidTo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-[#FEF7EC] px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
          >
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            <span>{couponVi.update.statusAction.extendNow}</span>
          </button>
        ) : coupon.status === 'Inactive' ? (
          <button
            type="button"
            disabled={exhausted}
            title={
              exhausted
                ? 'Mã đã dùng hết lượt. Vui lòng tăng giới hạn lượt dùng và lưu trước khi kích hoạt lại.'
                : undefined
            }
            onClick={() => {
              if (exhausted) return;
              setDialogAction('activate');
              setDialogOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B6E7D3] bg-[#E5F6EF] px-4 py-2 text-xs font-bold text-[#0E7A56] hover:bg-emerald-100 transition disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span className="material-symbols-outlined text-[18px]">play_circle</span>
            <span>{couponVi.update.statusAction.activate}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDialogAction('deactivate');
              setDialogOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-[#C8233F] hover:bg-rose-100 transition"
          >
            <span className="material-symbols-outlined text-[18px]">pause_circle</span>
            <span>{couponVi.update.statusAction.deactivate}</span>
          </button>
        )}
      </div>

      {/* 2-Column Main Form: Left Form (8 cols) + Right Live Voucher Preview & Sticky Actions (4 cols) */}
      <form
        onSubmit={handleSave}
        noValidate
        aria-label={couponVi.update.formAriaLabel}
        aria-busy={saving}
        className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
      >
        {/* Left Column */}
        <div className="space-y-5 lg:col-span-8">
          {/* Server Notice Feedback */}
          {serverNotice && (
            <div
              role="alert"
              className={`rounded-2xl border p-4 text-xs font-bold ${
                serverNotice.tone === 'success'
                  ? 'border-[#B6E7D3] bg-[#E5F6EF] text-[#0E7A56]'
                  : serverNotice.tone === 'pending'
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-rose-200 bg-rose-50 text-[#C8233F]'
              }`}
            >
              {serverNotice.message}
            </div>
          )}
          {conflict && (
            <button
              type="button"
              onClick={handleReloadAfterConflict}
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
            >
              {couponVi.update.actions.reloadLatest}
            </button>
          )}

          {/* Expired Action Guidance Banner */}
          {expired && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-[#FEF7EC] p-4 text-xs text-amber-950"
            >
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined shrink-0 text-[20px] text-amber-700">
                  warning
                </span>
                <div>
                  <p className="font-extrabold">
                    {couponVi.update.expiredBanner.title.replace('{date}', formatDate(coupon.validTo))}
                  </p>
                  <p className="mt-0.5 leading-relaxed text-amber-900/90">
                    {couponVi.update.expiredBanner.body}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={focusValidTo}
                className="shrink-0 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-800 transition"
              >
                {couponVi.update.statusAction.extendNow}
              </button>
            </div>
          )}

          {/* Booking Preservation Notice */}
          {coupon.usageCount > 0 && (
            <div className="rounded-2xl border border-[#E5D3B3] bg-[#FDF8EE] px-4 py-3.5 text-xs text-[#6B4610] shadow-xs">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined shrink-0 text-[20px] text-[#B45309]">
                  verified_user
                </span>
                <div className="space-y-0.5">
                  <p className="font-extrabold">
                    {couponVi.update.bookingPreservation.title.replace('{count}', String(coupon.usageCount))}
                  </p>
                  <p className="leading-relaxed text-[#7A5318]">
                    {coupon.validFromUtc
                      ? couponVi.update.bookingPreservation.occupied
                      : couponVi.update.bookingPreservation.redeemed.replace(
                          '{count}',
                          String(coupon.usageCount)
                        )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 1. Thông tin ưu đãi */}
          <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFE9] pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
                  <span className="material-symbols-outlined text-[18px]">local_offer</span>
                </span>
                <h2 className="text-sm font-extrabold text-[#1C2928]">
                  1. {couponVi.create.sections.general}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE2DD] bg-[#F4F5F2] px-2.5 py-1 text-[11px] font-semibold text-[#536560]">
                <span className="material-symbols-outlined text-[14px]">lock</span>
                {couponVi.update.immutableBadge}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              {/* Read-Only Coupon Code + Discount Type */}
              <div className="sm:col-span-5">
                <span className="mb-1 block text-xs font-bold text-[#536560]">
                  {couponVi.create.fields.couponCode} · {couponVi.update.discountTypeLabel}
                </span>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="material-symbols-outlined text-[16px] text-[#5B6E69]">lock</span>
                    <span className="truncate font-mono text-xs font-black tracking-wider text-[#174B4A]">
                      {coupon.couponCode}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#DCE2DD] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#536560]">
                    {discountTypeShort}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5B6E69]">{couponVi.update.couponCodeNote}</p>
              </div>

              {/* Coupon Name */}
              <div className="sm:col-span-7">
                <label htmlFor="couponName" className="mb-1 block text-xs font-bold text-[#1C2928]">
                  {couponVi.create.fields.name} <span className="text-[#C8233F]">*</span>
                </label>
                <input
                  id="couponName"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  placeholder={couponVi.create.fields.namePlaceholder}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'couponName-error' : undefined}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-semibold text-[#1C2928] transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                    errors.name ? 'border-[#C8233F] bg-rose-50/30' : 'border-[#DCE2DD] bg-white'
                  }`}
                />
                {errors.name && (
                  <p id="couponName-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                    {errors.name}
                  </p>
                )}
              </div>
            </div>

            {/* Discount Values with unit suffix + Vietnamese formatted helper */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="discountValue" className="mb-1 block text-xs font-bold text-[#1C2928]">
                  {coupon.discountType === 'Percentage'
                    ? couponVi.create.fields.discountValuePercentage
                    : couponVi.create.fields.discountValueFlat}{' '}
                  <span className="text-[#C8233F]">*</span>
                </label>
                <div className="relative">
                  <input
                    id="discountValue"
                    type="number"
                    min="1"
                    max={coupon.discountType === 'Percentage' ? 100 : undefined}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    aria-invalid={Boolean(errors.discountValue)}
                    aria-describedby={errors.discountValue ? 'discountValue-error' : undefined}
                    className={`w-full rounded-xl border py-2.5 pl-3.5 pr-9 text-xs font-extrabold text-[#1C2928] transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                      errors.discountValue ? 'border-[#C8233F] bg-rose-50/30' : 'border-[#DCE2DD] bg-white'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5B6E69]">
                    {coupon.discountType === 'Percentage' ? '%' : '₫'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5B6E69]">
                  {coupon.discountType === 'Percentage'
                    ? couponVi.create.fields.discountValuePercentageHelp
                    : `= ${formatCurrency(numericDiscount)}`}
                </p>
                {errors.discountValue && (
                  <p id="discountValue-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                    {errors.discountValue}
                  </p>
                )}
              </div>

              {coupon.discountType === 'Percentage' && (
                <div>
                  <label htmlFor="maxDiscountAmount" className="mb-1 block text-xs font-bold text-[#1C2928]">
                    {couponVi.create.fields.maxDiscountAmount} <span className="text-[#C8233F]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="maxDiscountAmount"
                      type="number"
                      min="0"
                      step="10000"
                      value={maxDiscountAmount}
                      onChange={(e) => setMaxDiscountAmount(e.target.value)}
                      aria-invalid={Boolean(errors.maxDiscountAmount)}
                      aria-describedby={errors.maxDiscountAmount ? 'maxDiscountAmount-error' : undefined}
                      className={`w-full rounded-xl border py-2.5 pl-3.5 pr-8 text-xs font-bold text-[#1C2928] transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                        errors.maxDiscountAmount ? 'border-[#C8233F] bg-rose-50/30' : 'border-[#DCE2DD] bg-white'
                      }`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5B6E69]">
                      ₫
                    </span>
                  </div>
                  {numericCap !== null && Number.isFinite(numericCap) && (
                    <p className="mt-1 text-[11px] font-semibold text-[#174B4A]">
                      = {formatCurrency(numericCap)}
                    </p>
                  )}
                  {errors.maxDiscountAmount && (
                    <p id="maxDiscountAmount-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                      {errors.maxDiscountAmount}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="minSpend" className="mb-1 block text-xs font-bold text-[#1C2928]">
                  {couponVi.create.fields.minSpend}
                </label>
                <div className="relative">
                  <input
                    id="minSpend"
                    type="number"
                    min="0"
                    step="50000"
                    value={minSpend}
                    onChange={(e) => setMinSpend(e.target.value)}
                    aria-invalid={Boolean(errors.minSpend)}
                    aria-describedby={errors.minSpend ? 'minSpend-error' : undefined}
                    className={`w-full rounded-xl border py-2.5 pl-3.5 pr-8 text-xs font-bold text-[#1C2928] transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                      errors.minSpend ? 'border-[#C8233F] bg-rose-50/30' : 'border-[#DCE2DD] bg-white'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5B6E69]">
                    ₫
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5B6E69]">= {formatCurrency(numericMinSpend)}</p>
                {errors.minSpend && (
                  <p id="minSpend-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                    {errors.minSpend}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 2. Thời gian hiệu lực & Giới hạn lượt dùng */}
          <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFE9] pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
                  <span className="material-symbols-outlined text-[18px]">event</span>
                </span>
                <h2 className="text-sm font-extrabold text-[#1C2928]">
                  2. {couponVi.create.sections.validity}
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#5B6E69]">{couponVi.update.timezone}</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="validFrom" className="text-xs font-bold text-[#1C2928]">
                    {couponVi.create.fields.validFrom} <span className="text-[#C8233F]">*</span>
                  </label>
                  {startPassed && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5B6E69]">
                      <span className="material-symbols-outlined text-[14px]">lock</span>
                      {couponVi.update.startLockedBadge}
                    </span>
                  )}
                </div>
                <input
                  id="validFrom"
                  type={coupon.validFromUtc ? 'datetime-local' : 'date'}
                  value={validFrom}
                  disabled={startPassed}
                  onChange={(e) => setValidFrom(e.target.value)}
                  aria-invalid={Boolean(errors.validFrom)}
                  aria-describedby={errors.validFrom ? 'validFrom-error' : undefined}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                    startPassed
                      ? 'border-[#DCE2DD] bg-[#F4F5F2] text-[#7A8B86] cursor-not-allowed'
                      : 'border-[#DCE2DD] bg-white text-[#1C2928]'
                  }`}
                />
                {errors.validFrom && (
                  <p id="validFrom-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                    {errors.validFrom}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="validTo" className="mb-1 block text-xs font-bold text-[#1C2928]">
                  {couponVi.create.fields.validTo} <span className="text-[#C8233F]">*</span>
                </label>
                <input
                  ref={validToInputRef}
                  id="validTo"
                  type={coupon.validToUtc ? 'datetime-local' : 'date'}
                  value={validTo}
                  onChange={(e) => setValidTo(e.target.value)}
                  aria-invalid={Boolean(errors.validTo)}
                  aria-describedby={errors.validTo ? 'validTo-error' : undefined}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-semibold text-[#1C2928] transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                    errors.validTo ? 'border-[#C8233F] bg-rose-50/30' : 'border-[#DCE2DD] bg-white'
                  }`}
                />
                {errors.validTo && (
                  <p id="validTo-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                    {errors.validTo}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="usageLimit" className="text-xs font-bold text-[#1C2928]">
                    {couponVi.create.fields.usageLimit}
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#536560]">
                    <input
                      type="checkbox"
                      checked={usageUnlimited}
                      onChange={(e) => setUsageUnlimited(e.target.checked)}
                      className="accent-[#174B4A]"
                    />
                    {couponVi.update.usage.unlimited}
                  </label>
                </div>
                <input
                  id="usageLimit"
                  type="number"
                  min={Math.max(1, coupon.usageCount)}
                  step={1}
                  value={usageLimit}
                  disabled={usageUnlimited}
                  placeholder={usageUnlimited ? couponVi.update.usage.unlimited : undefined}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  aria-invalid={Boolean(errors.usageLimit)}
                  aria-describedby={errors.usageLimit ? 'usageLimit-error' : 'usageLimit-desc'}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                    errors.usageLimit
                      ? 'border-[#C8233F] bg-rose-50/30 text-[#1C2928]'
                      : usageUnlimited
                        ? 'border-[#DCE2DD] bg-[#F4F5F2] text-[#7A8B86]'
                        : 'border-[#DCE2DD] bg-white text-[#1C2928]'
                  }`}
                />
                <p id="usageLimit-desc" className="mt-1 text-[11px] text-[#5B6E69]">
                  {coupon.validFromUtc
                    ? couponVi.update.usage.occupiedMinimum.replace('{count}', String(coupon.usageCount))
                    : couponVi.update.usage.redeemedMinimum.replace('{count}', String(coupon.usageCount))}
                </p>
                {!usageUnlimited &&
                  usageLimit.trim() !== '' &&
                  Number(usageLimit) === coupon.usageCount && (
                    <p role="status" className="mt-1 text-[11px] font-semibold text-amber-700">
                      {couponVi.update.usage.currentlyFull}
                    </p>
                  )}
                {errors.usageLimit && (
                  <p id="usageLimit-error" role="alert" className="mt-1 text-xs font-bold text-[#C8233F]">
                    {errors.usageLimit}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="usageLimitPerTraveler" className="text-xs font-bold text-[#1C2928]">
                    {couponVi.create.fields.usageLimitPerTraveler}
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#536560]">
                    <input
                      type="checkbox"
                      checked={perUserUnlimited}
                      onChange={(e) => setPerUserUnlimited(e.target.checked)}
                      className="accent-[#174B4A]"
                    />
                    {couponVi.update.usage.unlimitedPerTraveler}
                  </label>
                </div>
                <input
                  id="usageLimitPerTraveler"
                  type="number"
                  min={1}
                  step={1}
                  value={usageLimitPerTraveler}
                  disabled={perUserUnlimited}
                  placeholder={perUserUnlimited ? couponVi.update.usage.unlimitedPerTraveler : undefined}
                  onChange={(e) => setUsageLimitPerTraveler(e.target.value)}
                  aria-invalid={Boolean(errors.usageLimitPerTraveler)}
                  aria-describedby={
                    errors.usageLimitPerTraveler ? 'usageLimitPerTraveler-error' : undefined
                  }
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold transition focus:outline-hidden focus:ring-2 focus:ring-[#174B4A] ${
                    errors.usageLimitPerTraveler
                      ? 'border-[#C8233F] bg-rose-50/30 text-[#1C2928]'
                      : perUserUnlimited
                        ? 'border-[#DCE2DD] bg-[#F4F5F2] text-[#7A8B86]'
                        : 'border-[#DCE2DD] bg-white text-[#1C2928]'
                  }`}
                />
                <p className="mt-1 text-[11px] text-[#5B6E69]">
                  {couponVi.create.fields.usageLimitPerTravelerHelp}
                </p>
                {errors.usageLimitPerTraveler && (
                  <p
                    id="usageLimitPerTraveler-error"
                    role="alert"
                    className="mt-1 text-xs font-bold text-[#C8233F]"
                  >
                    {errors.usageLimitPerTraveler}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 3. Phạm vi Tour áp dụng */}
          <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFE9] pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
                  <span className="material-symbols-outlined text-[18px]">tour</span>
                </span>
                <h2 className="text-sm font-extrabold text-[#1C2928]">
                  3. {couponVi.create.sections.scope} ({selectedScopeCount}/{eligibleTours.length})
                </h2>
              </div>

              {eligibleTours.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleSelectAllTours}
                    className="font-bold text-[#174B4A] hover:underline"
                  >
                    {couponVi.create.fields.selectAllTours}
                  </button>
                  <span className="text-[#DCE2DD]">&middot;</span>
                  <button
                    type="button"
                    onClick={handleClearTours}
                    className="font-semibold text-[#5B6E69] hover:underline"
                  >
                    {couponVi.create.fields.clearTours}
                  </button>
                </div>
              )}
            </div>

            {eligibleTours.length === 0 && (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-[#FEF7EC] p-3.5 text-xs text-amber-900"
              >
                <p className="font-extrabold">{couponVi.create.fields.noEligibleToursTitle}</p>
                <p className="mt-1 leading-relaxed text-amber-800">
                  {couponVi.create.fields.noEligibleToursHelp}
                </p>
              </div>
            )}

            <p className="text-xs text-[#536560]">
              {couponVi.update.scopeSelection.replace('{count}', String(selectedScopeCount))}
            </p>

            <label
              className={`flex items-center gap-2.5 text-xs font-bold ${
                eligibleTours.length > 0
                  ? 'cursor-pointer text-[#1C2928]'
                  : 'cursor-not-allowed text-[#9AA8A3]'
              }`}
            >
              <input
                type="checkbox"
                checked={appliesToAllTours}
                disabled={eligibleTours.length === 0}
                onChange={(e) => setAppliesToAllTours(e.target.checked)}
                className="h-4 w-4 rounded border-[#DCE2DD] accent-[#174B4A] disabled:opacity-50"
              />
              <span>{couponVi.create.fields.appliesToAllTours}</span>
            </label>

            {!appliesToAllTours && eligibleTours.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="relative">
                  <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#5B6E69]">
                    search
                  </span>
                  <input
                    type="search"
                    value={tourQuery}
                    onChange={(e) => setTourQuery(e.target.value)}
                    placeholder={couponVi.create.fields.searchToursPlaceholder}
                    className="w-full rounded-xl border border-[#DCE2DD] bg-[#FAF9F5] py-2 pl-9 pr-3 text-xs text-[#1C2928] placeholder:text-[#7A8B86] focus:border-[#174B4A] focus:bg-white focus:outline-hidden"
                  />
                </div>

                <div className="max-h-60 divide-y divide-[#ECEFE9] overflow-y-auto rounded-xl border border-[#DCE2DD]">
                  {visibleTours.map((tour) => {
                    const isSelected = selectedTourIds.includes(tour.id);
                    return (
                      <label
                        key={tour.id}
                        className={`flex cursor-pointer items-center justify-between gap-3 p-3 text-xs transition ${
                          isSelected ? 'bg-[#E8F0EA]/45' : 'bg-white hover:bg-[#FAF9F5]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleTourSelection(tour.id)}
                            className="h-4 w-4 shrink-0 rounded border-[#DCE2DD] accent-[#174B4A]"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#1C2928]">{tour.title}</p>
                            <p className="truncate text-[11px] text-[#5B6E69]">
                              {tour.destination ? `${tour.destination} · ` : ''}
                              <span className="font-mono">{tour.tourCode}</span>
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-extrabold text-[#174B4A]">
                          {formatCurrency(tour.basePrice)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {errors.appliedTourIds && (
              <p role="alert" className="text-xs font-bold text-[#C8233F]">
                {errors.appliedTourIds}
              </p>
            )}
          </section>
        </div>

        {/* Right Column: Live Coastal Voucher Ticket Preview + Usage Progress + Sticky Actions */}
        <div className="space-y-4 lg:sticky lg:top-6 lg:col-span-4">
          <div className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B6E69]">
                {couponVi.update.preview.sectionTitle}
              </span>
              <span className="text-[11px] font-bold text-[#174B4A]">
                {couponVi.update.preview.liveLabel}
              </span>
            </div>

            {/* Coastal Boarding-Pass Voucher Card */}
            <div className="overflow-hidden rounded-2xl border border-[#174B4A]/20 shadow-xs">
              <div className="bg-gradient-to-br from-[#103B39] via-[#174B4A] to-[#1F6361] p-4 text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                    {couponVi.update.preview.brandLabel}
                  </span>
                  <span className="rounded-full border border-white/20 bg-white/15 px-2 py-0.5 text-[11px] font-bold">
                    {effectiveStatus === 'Active'
                      ? couponVi.statuses.active
                      : effectiveStatus === 'Inactive'
                        ? couponVi.statuses.inactive
                        : effectiveStatus === 'Scheduled'
                          ? couponVi.statuses.scheduled
                          : couponVi.statuses.expired}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xl font-black tracking-wider">{coupon.couponCode}</p>
                <p className="mt-0.5 truncate text-xs font-semibold text-white/90">
                  {name.trim() || couponVi.update.preview.untitled}
                </p>
                <div className="mt-3 border-t border-dashed border-white/25 pt-2.5 text-sm font-extrabold">
                  {discountHeadline}
                </div>
              </div>
              <div className="space-y-1.5 bg-[#FAF9F5] px-4 py-3 text-xs text-[#536560]">
                <div className="flex justify-between gap-2">
                  <span>{couponVi.update.preview.minSpend}</span>
                  <span className="font-bold text-[#1C2928]">{formatCurrency(numericMinSpend)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>{couponVi.update.preview.validUntil}</span>
                  <span className="font-bold text-[#1C2928]">{formatDate(validTo || coupon.validTo)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>{couponVi.update.preview.scope}</span>
                  <span className="font-bold text-[#174B4A]">
                    {couponVi.list.table.toursCount.replace('{count}', String(selectedScopeCount))}
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Usage Progress Gauge */}
            <div className="space-y-2 rounded-xl border border-[#ECEFE9] bg-[#FAF9F5] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#1C2928]">{couponVi.update.preview.progressTitle}</span>
                <span className="font-extrabold text-[#174B4A]">
                  <span>{coupon.usageCount}</span>
                  <span> / {parsedLimit === null ? '∞' : parsedLimit}</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E3E9E4]">
                <div
                  className="h-full rounded-full bg-[#174B4A] transition-all"
                  style={{
                    width: `${parsedLimit === null ? 0 : Math.max(usagePct, coupon.usageCount > 0 ? 6 : 0)}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-[#5B6E69]">
                <span>
                  {couponVi.update.preview.remaining}:{' '}
                  <strong className="text-[#1C2928]">
                    {remainingUsages === null
                      ? couponVi.update.metrics.unlimited
                      : couponVi.update.preview.remainingSlots.replace('{count}', String(remainingUsages))}
                  </strong>
                </span>
                <span>
                  {couponVi.update.preview.perTraveler}:{' '}
                  <strong className="text-[#1C2928]">
                    {perUserUnlimited || !usageLimitPerTraveler.trim()
                      ? couponVi.update.metrics.unlimited
                      : couponVi.update.preview.perTravelerTimes.replace('{count}', usageLimitPerTraveler.trim())}
                  </strong>
                </span>
              </div>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={saving || eligibleTours.length === 0}
                className="w-full rounded-xl bg-[#174B4A] py-3 text-xs font-extrabold text-white shadow-xs hover:bg-[#103B39] transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? couponVi.update.actions.saving : couponVi.update.actions.save}
              </button>

              <span role="status" aria-live="polite" className="sr-only">
                {saving ? couponVi.update.actions.saving : ''}
              </span>

              <Link
                href={returnUrl}
                className="block w-full rounded-xl border border-[#DCE2DD] bg-white py-2.5 text-center text-xs font-bold text-[#1C2928] hover:bg-[#F7F5EF] transition"
              >
                {couponVi.update.actions.cancel}
              </Link>
            </div>
          </div>
        </div>
      </form>

      {/* Confirmation Dialog (CR-05) */}
      <DeactivateCouponDialog
        open={dialogOpen}
        action={dialogAction}
        couponCode={coupon.couponCode}
        usageCount={coupon.usageCount}
        usageLimit={coupon.usageLimit}
        loading={dialogLoading}
        onClose={() => setDialogOpen(false)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
}

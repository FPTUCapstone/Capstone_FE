/* eslint-disable @next/next/no-img-element */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import type { WebAuthContext } from '@/features/auth/session/authSession';
import type { TourDetailDto, TourScheduleDto } from '@/features/public/tours/types/tour';
import { ROUTES } from '@/lib/routes';
import { BookingContractPreview } from './BookingContractPreview';
import { BookingContractDownload } from './BookingContractDownload';
import { createBooking, quoteBooking } from '../services/bookingApi';
import { BookingApiError } from '../types/booking';
import { buildRefundTierNotice } from '../utils/refundTierNotice';
import type {
  BookingDto,
  BookingParticipantRequestDto,
  BookingPaymentPlan,
  BookingQuoteDto,
  ParticipantType,
} from '../types/booking';
import { DEMO_COUPON_CODES } from '../data/bookingDemoFixtures';
import { errorText } from '@/lib/vietnameseText';
import { isBookableSchedule, scheduleAvailabilityText } from '@/features/public/tours/utils/scheduleAvailability';

interface TourBookingViewProps {
  tour: TourDetailDto;
  initialScheduleId?: string;
  initialAdultCount?: number;
  initialChildCount?: number;
  initialInfantCount?: number;
  isDemo?: boolean;
  userContext: WebAuthContext | null;
  /** Loaded from the Traveler profile; it is intentionally separate from the auth session. */
  profilePhone?: string | null;
  onSelectionChange?: (scheduleId: string, adults: number, children: number, infants: number) => void;
  partyResetNotice?: boolean;
}

type RequiredField = 'leadName' | 'leadPhone' | 'leadEmail' | 'agreedTerms';
type RequiredFieldErrors = Partial<Record<RequiredField, string>>;

interface ParticipantInfo {
  key: string;
  label: string;
  participantType: ParticipantType;
  fullName: string;
  phoneNumber: string;
  dateOfBirth: string;
}

function buildParticipantSlots(
  adultCount: number,
  childCount: number,
  infantCount: number,
): Omit<ParticipantInfo, 'fullName' | 'phoneNumber' | 'dateOfBirth'>[] {
  const slots: Omit<ParticipantInfo, 'fullName' | 'phoneNumber' | 'dateOfBirth'>[] = [];
  for (let i = 2; i <= adultCount; i++) {
    slots.push({ key: `adult-${i}`, label: `Người lớn ${i}`, participantType: 'Adult' });
  }
  for (let i = 1; i <= childCount; i++) {
    slots.push({ key: `child-${i}`, label: `Trẻ em ${i}`, participantType: 'Child' });
  }
  for (let i = 1; i <= infantCount; i++) {
    slots.push({ key: `infant-${i}`, label: `Em bé ${i}`, participantType: 'Infant' });
  }
  return slots;
}

function formatCurrency(amount: number, currency: string = 'VND'): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currency === 'VND' ? 'VND' : currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDatetime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return isoString;
  }
}

export function TourBookingView({
  tour,
  initialScheduleId,
  initialAdultCount,
  initialChildCount,
  initialInfantCount,
  isDemo = false,
  userContext,
  profilePhone,
  onSelectionChange,
  partyResetNotice,
}: TourBookingViewProps) {
  const router = useRouter();
  const phoneInputId = useId();
  const couponInputId = useId();
  const leadNameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const leadEmailInputRef = useRef<HTMLInputElement>(null);
  const termsInputRef = useRef<HTMLInputElement>(null);

  // Find selected schedule. A departure is selectable only while the server still says it is bookable
  // (capacity left and registration open, BR-60); a link to a closed departure must not pre-select it.
  const availableSchedules = useMemo(() => {
    return (tour.schedules ?? []).filter(isBookableSchedule);
  }, [tour.schedules]);

  const defaultSchedule = useMemo(() => {
    if (initialScheduleId) {
      const match = tour.schedules.find((s) => s.scheduleId === initialScheduleId);
      if (match && isBookableSchedule(match)) return match;
    }
    return availableSchedules[0] ?? tour.schedules[0] ?? null;
  }, [initialScheduleId, tour.schedules, availableSchedules]);

  const [selectedSchedule, setSelectedSchedule] = useState<TourScheduleDto | null>(defaultSchedule);

  // Traveler Counts
  const [adultCount, setAdultCount] = useState<number>(() => initialAdultCount ?? (isDemo ? 2 : 1));
  const [childCount, setChildCount] = useState<number>(
    () => initialChildCount ?? (isDemo && initialAdultCount === undefined ? 1 : 0),
  );
  const [infantCount, setInfantCount] = useState<number>(() => initialInfantCount ?? 0);
  const [showPartyResetNotice, setShowPartyResetNotice] = useState(partyResetNotice ?? false);

  // Lead Traveler Info (prefill from userContext or demo)
  const [leadName, setLeadName] = useState<string>(
    userContext?.fullName || (isDemo ? 'Nguyễn Minh Phúc' : ''),
  );
  // `null` means the traveler has not edited this field. That lets a profile value that arrives
  // after the form render act as a default without an effect that overwrites an explicit edit.
  const [leadPhone, setLeadPhone] = useState<string | null>(
    isDemo ? '0905123456' : null,
  );
  const resolvedLeadPhone = leadPhone ?? profilePhone?.trim() ?? '';
  const [requiredFieldErrors, setRequiredFieldErrors] = useState<RequiredFieldErrors>({});
  const [leadEmail, setLeadEmail] = useState<string>(
    userContext?.email || (isDemo ? 'traveler@tripmate.vn' : ''),
  );

  // Discount code — applying only stages the code; the server quote (BR-63) decides eligibility and discount.
  const [couponCode, setCouponCode] = useState<string>(isDemo ? 'HOIAN15' : '');
  const [appliedVoucherCode, setAppliedVoucherCode] = useState<string | null>(isDemo ? 'HOIAN15' : null);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Payment plan choice (ISSUE-251): defaults to Deposit when the tour allows it, falls back to Full if ineligible.
  const [paymentPlan, setPaymentPlan] = useState<BookingPaymentPlan>(
    tour.allowDeposit ? 'Deposit' : 'Full',
  );

  // Server-computed quote (BE spec §3.1). The client never computes price itself.
  const [quoteState, setQuoteState] = useState<{ signature: string; quote: BookingQuoteDto } | null>(null);
  const contractDialog = useRef<HTMLDialogElement>(null);
  const [previewVersion, setPreviewVersion] = useState<string | null>(null);
  const [acceptedContractToken, setAcceptedContractToken] = useState<string | null>(null);
  const [quoteRevision, setQuoteRevision] = useState(0);
  const [quoteFailure, setQuoteFailure] = useState<{ signature: string; message: string } | null>(null);
  const bookingAttemptRef = useRef<{ signature: string; key: string } | null>(null);

  // Additional participant info (everyone except the lead traveler)
  const [participantInfoMap, setParticipantInfoMap] = useState<Record<string, ParticipantInfo>>({});
  const participantSlots = useMemo(
    () => buildParticipantSlots(adultCount, childCount, infantCount),
    [adultCount, childCount, infantCount],
  );
  const [participantErrors, setParticipantErrors] = useState<Record<string, string>>({});

  const updateParticipant = (key: string, field: keyof Pick<ParticipantInfo, 'fullName' | 'phoneNumber' | 'dateOfBirth'>, value: string) => {
    setParticipantInfoMap((prev) => {
      const slot = participantSlots.find((s) => s.key === key);
      if (!slot) return prev;
      const existing = prev[key] ?? { ...slot, fullName: '', phoneNumber: '', dateOfBirth: '' };
      return { ...prev, [key]: { ...existing, [field]: value } };
    });
    const errorKey = `${key}:${field}`;
    setParticipantErrors((prev) => {
      if (!prev[errorKey]) return prev;
      const next = { ...prev };
      delete next[errorKey];
      return next;
    });
  };

  // Terms agreement (explicit opt-in required)
  const [agreedTerms, setAgreedTerms] = useState<boolean>(false);

  // UC-27 ends at a confirmed PendingPayment booking; "created" switches the view to that
  // confirmation. Payment (UC-28) is a separate, user-initiated navigation, never started here.
  const [createdBooking, setCreatedBooking] = useState<BookingDto | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  // Remaining capacity still comes from the already-loaded tour detail for the selector/counter UI.
  const remainingSlots = quoteState?.quote.tourScheduleId === selectedSchedule?.scheduleId
    ? quoteState?.quote.remainingSlots ?? 0
    : selectedSchedule?.remainingSlots ?? 0;
  const totalTravelers = adultCount + childCount + infantCount;
  const isOverCapacity = totalTravelers > remainingSlots;
  const quoteSignature = selectedSchedule
    ? `${selectedSchedule.scheduleId}|${adultCount}|${childCount}|${infantCount}|${appliedVoucherCode ?? ''}|${paymentPlan}`
    : '';

  // A quote fetched for a now-invalid or stale input must never be trusted for display or submission.
  const isQuoteInputValid =
    Boolean(selectedSchedule) &&
    isBookableSchedule(selectedSchedule!) &&
    totalTravelers > 0 &&
    !isOverCapacity;
  const effectiveQuote =
    isQuoteInputValid && quoteState?.signature === quoteSignature ? quoteState.quote : null;
  const quoteError = isQuoteInputValid && quoteFailure?.signature === quoteSignature ? quoteFailure.message : null;
  const quoteLoading = isQuoteInputValid && !effectiveQuote && !quoteError;

  // Monetary amounts are valid only once the server has produced a quote.
  const findLine = (type: ParticipantType) =>
    effectiveQuote?.priceBreakdown.find((line) => line.participantType === type);
  const adultLine = findLine('Adult');
  const childLine = findLine('Child');
  const infantLine = findLine('Infant');
  const discountAmount = effectiveQuote?.discountAmount;
  const totalAmount = effectiveQuote?.totalAmount;
  const voucherOptions = isDemo
    ? Object.entries(DEMO_COUPON_CODES).map(([code, voucher]) => ({ code, label: voucher.label }))
    : (effectiveQuote?.availableVouchers ?? []).map((voucher) => ({
        code: voucher.code,
        label: `${voucher.name} · Giảm ${formatCurrency(voucher.discountAmount)}`,
      }));
  const selectedCouponCode = voucherOptions.some((voucher) => voucher.code === couponCode) ? couponCode : '';
  const appliedVoucherLabel = effectiveQuote?.appliedVoucher?.code ?? null;
  const effectivePaymentPlan: BookingPaymentPlan =
    effectiveQuote?.selectedPaymentPlan === 'Deposit' && effectiveQuote.depositEligible
      ? 'Deposit'
      : 'Full';
  const amountDueNow =
    effectiveQuote?.amountDueNow !== undefined
      ? effectiveQuote.amountDueNow
      : totalAmount;

  // UC-27 BR-63: re-quote from the server whenever the inputs that affect price change. Debounced
  // and cancelled on change so a fast typist / counter-clicker never races an earlier request.
  useEffect(() => {
    if (!selectedSchedule || !isBookableSchedule(selectedSchedule) || totalTravelers === 0 || isOverCapacity) {
      return;
    }

    const reqSignature = quoteSignature;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      quoteBooking(
        {
          tourScheduleId: selectedSchedule.scheduleId,
          participantCounts: { adult: adultCount, child: childCount, infant: infantCount },
          voucherCode: appliedVoucherCode ?? undefined,
          paymentPlan,
        },
        tour.tourId,
        { allowDemo: isDemo, signal: controller.signal },
      )
        .then((result) => {
          if (controller.signal.aborted) return;
          setQuoteState({ signature: reqSignature, quote: result });
          setQuoteFailure(null);
          if (appliedVoucherCode && !result.appliedVoucher) {
            setCouponError('Mã ưu đãi không hợp lệ hoặc đã hết lượt áp dụng.');
          } else {
            setCouponError(null);
          }
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setQuoteState(null);
          setQuoteFailure({ signature: reqSignature, message: errorText(err, 'Không thể tải báo giá từ máy chủ.') });
        });
    }, 300);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    selectedSchedule,
    tour.tourId,
    adultCount,
    childCount,
    infantCount,
    appliedVoucherCode,
    paymentPlan,
    isDemo,
    totalTravelers,
    isOverCapacity,
    quoteSignature,
    quoteRevision,
  ]);

  const updateParty = (adults: number, children: number, infants: number) => {
    setShowPartyResetNotice(false);
    setAdultCount(adults);
    setChildCount(children);
    setInfantCount(infants);
    if (selectedSchedule) onSelectionChange?.(selectedSchedule.scheduleId, adults, children, infants);
  };

  // Coupon handling — "Apply" only stages the code; the next quote tells us if it was accepted.
  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    const cleanCode = couponCode.trim().toUpperCase();
    setAppliedVoucherCode(cleanCode || null);
  };

  const handleRemoveCoupon = () => {
    setAppliedVoucherCode(null);
    setCouponCode('');
    setCouponError(null);
  };

  const clearRequiredFieldError = (field: RequiredField) => {
    setRequiredFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const focusRequiredField = (field: RequiredField) => {
    const input = field === 'leadName'
      ? leadNameInputRef.current
      : field === 'leadPhone'
        ? phoneInputRef.current
        : field === 'leadEmail'
          ? leadEmailInputRef.current
          : termsInputRef.current;
    requestAnimationFrame(() => {
      input?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      input?.focus();
    });
  };

  const validateRequiredFields = (): boolean => {
    const errors: RequiredFieldErrors = {};
    const normalizedLeadName = leadName.trim();
    const normalizedLeadPhone = resolvedLeadPhone.trim();
    if (!normalizedLeadName) {
      errors.leadName = 'Vui lòng nhập họ và tên trưởng đoàn.';
    } else if (normalizedLeadName.length > 150) {
      errors.leadName = 'Họ và tên trưởng đoàn không được vượt quá 150 ký tự.';
    }
    if (!normalizedLeadPhone) {
      errors.leadPhone = 'Vui lòng nhập số điện thoại liên hệ để tiếp tục đặt tour.';
    } else if (!/^\d+$/.test(normalizedLeadPhone)) {
      errors.leadPhone = 'Số điện thoại chỉ được chứa chữ số.';
    } else if (normalizedLeadPhone.length !== 10) {
      errors.leadPhone = 'Số điện thoại phải gồm đúng 10 chữ số.';
    } else if (!normalizedLeadPhone.startsWith('0')) {
      errors.leadPhone = 'Số điện thoại phải bắt đầu bằng số 0.';
    }
    if (!leadEmail.trim()) {
      errors.leadEmail = 'Vui lòng nhập email nhận vé điện tử.';
    } else if (leadEmail.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail.trim())) {
      errors.leadEmail = 'Vui lòng nhập địa chỉ email hợp lệ.';
    }
    if (!agreedTerms) errors.agreedTerms = 'Vui lòng đồng ý với điều khoản đặt tour và chính sách hoàn hủy.';

    const pErrors: Record<string, string> = {};
    for (const slot of participantSlots) {
      const info = participantInfoMap[slot.key];
      const name = info?.fullName?.trim() ?? '';
      if (!name) {
        pErrors[`${slot.key}:fullName`] = `Vui lòng nhập họ và tên cho ${slot.label}.`;
      } else if (name.length > 150) {
        pErrors[`${slot.key}:fullName`] = 'Họ và tên không được vượt quá 150 ký tự.';
      }
      const isPhoneRequired = slot.participantType === 'Adult';
      const phone = info?.phoneNumber?.trim() ?? '';
      if (!phone) {
        if (isPhoneRequired) {
          pErrors[`${slot.key}:phoneNumber`] = `Vui lòng nhập số điện thoại cho ${slot.label}.`;
        }
      } else if (!/^\d+$/.test(phone)) {
        pErrors[`${slot.key}:phoneNumber`] = 'Số điện thoại chỉ được chứa chữ số.';
      } else if (phone.length !== 10) {
        pErrors[`${slot.key}:phoneNumber`] = 'Số điện thoại phải gồm đúng 10 chữ số.';
      } else if (!phone.startsWith('0')) {
        pErrors[`${slot.key}:phoneNumber`] = 'Số điện thoại phải bắt đầu bằng số 0.';
      }
      const dob = info?.dateOfBirth?.trim() ?? '';
      if (!dob) {
        pErrors[`${slot.key}:dateOfBirth`] = `Vui lòng nhập ngày sinh cho ${slot.label}.`;
      }
    }
    setParticipantErrors(pErrors);

    setRequiredFieldErrors(errors);
    const firstInvalid = (['leadName', 'leadPhone', 'leadEmail', 'agreedTerms'] as const)
      .find((field) => Boolean(errors[field]));
    if (firstInvalid) {
      focusRequiredField(firstInvalid);
      return false;
    }
    if (Object.keys(pErrors).length > 0) {
      const firstErrorKey = Object.keys(pErrors)[0];
      const [slotKey, fieldName] = firstErrorKey.split(':');
      const inputId = `participant-${fieldName === 'fullName' ? 'name' : fieldName === 'phoneNumber' ? 'phone' : 'dob'}-${slotKey}`;
      const el = document.getElementById(inputId);
      requestAnimationFrame(() => {
        el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        el?.focus();
      });
      return false;
    }
    return true;
  };

  // Step 1 Submission: Create Booking
  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchedule || !isBookableSchedule(selectedSchedule)) return;
    if (adultCount < 1) {
      alert('Đơn đặt tour cần ít nhất 1 người lớn.');
      return;
    }
    if (isOverCapacity) {
      alert(`Số lượng khách (${totalTravelers}) vượt quá số chỗ còn trống (${remainingSlots}).`);
      return;
    }
    if (!validateRequiredFields()) return;

    if (!effectiveQuote || quoteLoading) {
      alert('Vui lòng chờ hệ thống tải xong báo giá trước khi xác nhận đặt tour.');
      return;
    }

    const contract = effectiveQuote.contract;
    if (contract && acceptedContractToken !== contract.acceptanceToken) return;
    const contractAcceptanceToken = contract?.acceptanceToken;

    // Demo is explicitly read-only (quote preview only): it must never create a booking, reserve
    // a seat, or lead to payment. Real submission always goes through the live Backend contract.
    if (isDemo) {
      setSubmissionError(
        'Chế độ xem trước (Demo) chỉ hiển thị báo giá mô phỏng và không tạo đơn đặt tour thật. Vui lòng tắt chế độ Demo để đặt tour thực tế.',
      );
      return;
    }

    setIsSubmitting(true);
    setSubmissionError(null);

    const participants: BookingParticipantRequestDto[] = [
      { fullName: leadName.trim(), participantType: 'Adult', phoneNumber: resolvedLeadPhone.trim(), email: leadEmail.trim() },
      ...participantSlots.map((slot) => {
        const info = participantInfoMap[slot.key];
        const dto: BookingParticipantRequestDto = {
          fullName: info?.fullName?.trim() || slot.label,
          participantType: slot.participantType,
        };
        if (info?.phoneNumber?.trim()) dto.phoneNumber = info.phoneNumber.trim();
        return dto;
      }),
    ];

    try {
      const submitSignature = JSON.stringify({
        tourScheduleId: selectedSchedule.scheduleId,
        participants,
        voucherCode: effectiveQuote.appliedVoucher?.code ?? null,
        paymentPlan: effectivePaymentPlan,
        contractAcceptanceToken,
      });
      if (bookingAttemptRef.current?.signature !== submitSignature) {
        bookingAttemptRef.current = { signature: submitSignature, key: crypto.randomUUID() };
      }
      const booking = await createBooking(
        {
          tourScheduleId: selectedSchedule.scheduleId,
          participants,
          voucherCode: effectiveQuote.appliedVoucher?.code,
          paymentPlan: effectivePaymentPlan,
          contractAcceptanceToken,
        },
        { idempotencyKey: bookingAttemptRef.current.key },
      );

      bookingAttemptRef.current = null;
      // UC-27 ends here at PendingPayment. Payment (UC-28) is a separate, user-initiated
      // navigation triggered by the "Pay now" button below — never started automatically.
      setCreatedBooking(booking);
    } catch (err: unknown) {
      const errorMsg =
        err instanceof BookingApiError
          ? err.message
          : errorText(err, 'Có lỗi xảy ra khi tạo đơn đặt tour.');
      if (err instanceof BookingApiError && err.problem?.errorCode === 'tour_booking.contract_acceptance_required') {
        setAcceptedContractToken(null);
        setQuoteState(null);
        setQuoteRevision((value) => value + 1);
      }
      setSubmissionError(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToPayment = () => {
    if (!createdBooking) return;
    router.push(`/bookings/${encodeURIComponent(createdBooking.bookingId)}/pay${isDemo ? '?demo=1' : ''}`);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 font-sans" lang="vi">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Đường dẫn điều hướng" className="mb-6 flex items-center gap-2 text-xs text-slate-500">
        <Link href={ROUTES.home} className="hover:text-[#103B39] transition">
          Trang chủ
        </Link>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <Link href={ROUTES.tours} className="hover:text-[#103B39] transition">
          Gói tour
        </Link>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <Link href={ROUTES.tour(tour.tourId)} className="hover:text-[#103B39] transition truncate max-w-xs">
          {tour.title}
        </Link>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <span className="font-semibold text-slate-900">Xác nhận đặt tour</span>
      </nav>

      {/* Demo notice bar when in demo mode */}
      {isDemo && (
        <div className="mb-6 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-900 flex items-start justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-teal-600 text-lg">science</span>
            <div>
              <p className="font-bold">Chế độ xem trước trải nghiệm đặt tour</p>
              <p className="text-teal-700">
                Đang sử dụng dữ liệu mô phỏng để trải nghiệm tính năng đặt tour và nhận vé điện tử.
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-teal-200 px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase text-teal-900">
            CHỈ ĐỂ DEMO
          </span>
        </div>
      )}

      {/* Stepper Indicator */}
      <div className="mb-8 flex items-center justify-center gap-2 sm:gap-4 text-xs">
        <div className={`flex items-center gap-2 font-bold ${createdBooking ? 'text-slate-400' : 'text-[#103B39]'}`}>
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
              createdBooking ? 'bg-emerald-600 text-white' : 'bg-[#103B39] text-white shadow-sm'
            }`}
          >
            {createdBooking ? '✓' : '1'}
          </span>
          <span>1. Xác nhận đặt tour</span>
        </div>

        <div className="h-0.5 w-8 sm:w-16 bg-slate-200" />

        <div className={`flex items-center gap-2 font-bold ${createdBooking ? 'text-[#103B39]' : 'text-slate-400'}`}>
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
              createdBooking ? 'bg-[#103B39] text-white shadow-sm' : 'bg-slate-200 text-slate-500'
            }`}
          >
            2
          </span>
          <span>2. Thanh toán điện tử</span>
        </div>

        <div className="h-0.5 w-8 sm:w-16 bg-slate-200" />

        <div className="flex items-center gap-2 font-bold text-slate-400">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-slate-500 text-xs">
            3
          </span>
          <span>3. Nhận vé QR E-ticket</span>
        </div>
      </div>

      {/* Pending BE Notification banner (Real mode) */}
      {submissionError && (
        <div role="alert" className="mb-6 rounded-2xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-red-600 text-xl">error</span>
            <div>
              <h4 className="font-bold text-sm text-red-900 mb-1">
                Không thể tạo đơn đặt tour
              </h4>
              <p className="text-red-800 leading-relaxed">{submissionError}</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Layout */}
      {!createdBooking ? (
        /* STEP 1: CONFIRM BOOKING FORM (UC-27) */
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Form Details (7 cols) */}
          <div className="space-y-6 lg:col-span-7">
            {/* Tour Mini Summary Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex items-center gap-4">
              <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                {tour.images?.[0] ? (
                  <img
                    src={tour.images[0]}
                    alt={tour.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <span className="material-symbols-outlined text-2xl">image</span>
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-[#103B39] mb-1">
                  {tour.operatorName}
                </span>
                <h2 className="text-base font-bold text-slate-900 line-clamp-1">{tour.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Thời lượng: {tour.durationDays} ngày • Điểm đón: {selectedSchedule?.meetingPoint || tour.meetingPoint || 'Đang cập nhật'}
                </p>
              </div>
            </div>

            {/* Schedule Selector */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#103B39] text-base">calendar_month</span>
                Chọn lịch khởi hành
              </h3>

              <div className="space-y-2">
                {tour.schedules.map((schedule) => {
                  const isSelected = selectedSchedule?.scheduleId === schedule.scheduleId;
                  const isAvailable = isBookableSchedule(schedule);

                  return (
                    <button
                      key={schedule.scheduleId}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => {
                        setSelectedSchedule(schedule);
                        onSelectionChange?.(schedule.scheduleId, adultCount, childCount, infantCount);
                      }}
                      className={`w-full text-left rounded-xl p-3.5 border transition flex items-center justify-between text-xs ${
                        isSelected
                          ? 'border-[#103B39] bg-teal-50/40 ring-1 ring-[#103B39]'
                          : isAvailable
                          ? 'border-slate-200 bg-white hover:border-slate-300'
                          : 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            Khởi hành: {formatDatetime(schedule.startDatetime)}
                          </span>
                          {isSelected && (
                            <span className="rounded-full bg-[#103B39] px-2 py-0.2 text-[10px] font-bold text-white">
                              Đã chọn
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Đến: {formatDatetime(schedule.endDatetime)}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="font-bold text-sm text-[#103B39]">
                          {formatCurrency(schedule.price, schedule.currency)}
                        </span>
                        <p className={`text-[11px] mt-0.5 ${schedule.remainingSlots > 5 ? 'text-slate-500' : 'text-amber-600 font-semibold'}`}>
                          {scheduleAvailabilityText(schedule)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Travelers Counter */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#103B39] text-base">group</span>
                Số lượng khách tham gia
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Chỗ trống còn lại: <strong className="text-slate-900">{remainingSlots}</strong> chỗ
              </p>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs space-y-3">
                {/* Adults */}
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="font-bold text-slate-900 block text-sm">Người lớn</span>
                    <span className="text-slate-500 text-[11px]">
                      {adultLine
                        ? `${formatCurrency(adultLine.unitPrice)} / khách`
                        : selectedSchedule?.price !== undefined
                          ? `${formatCurrency(selectedSchedule.price)} / khách`
                          : 'Đang tải báo giá…'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={adultCount <= 1}
                      onClick={() => updateParty(Math.max(1, adultCount - 1), childCount, infantCount)}
                      className="h-8 w-8 rounded-lg border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition flex items-center justify-center cursor-pointer"
                      aria-label="Giảm 1 người lớn"
                    >
                      –
                    </button>
                    <span className="w-5 text-center font-bold text-sm text-slate-900">
                      {adultCount}
                    </span>
                    <button
                      type="button"
                      disabled={totalTravelers >= remainingSlots}
                      onClick={() => updateParty(adultCount + 1, childCount, infantCount)}
                      className="h-8 w-8 rounded-lg bg-[#103B39] font-bold text-white hover:bg-[#174B4A] disabled:opacity-40 transition flex items-center justify-center cursor-pointer"
                      aria-label="Tăng 1 người lớn"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Children (4-11) */}
                <div className="flex items-center justify-between pt-3">
                  <div>
                    <span className="font-bold text-slate-900 block text-sm">Trẻ em (4–11 tuổi)</span>
                    <span className="text-slate-500 text-[11px]">
                      {childLine
                        ? `${formatCurrency(childLine.unitPrice)} / khách`
                        : selectedSchedule?.childPrice !== undefined
                          ? `${formatCurrency(selectedSchedule.childPrice)} / khách`
                          : selectedSchedule?.price !== undefined
                            ? `${formatCurrency(selectedSchedule.price)} / khách (áp dụng giá người lớn)`
                            : 'Đang tải báo giá…'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={childCount <= 0}
                      onClick={() => updateParty(adultCount, Math.max(0, childCount - 1), infantCount)}
                      className="h-8 w-8 rounded-lg border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition flex items-center justify-center cursor-pointer"
                      aria-label="Giảm 1 trẻ em"
                    >
                      –
                    </button>
                    <span className="w-5 text-center font-bold text-sm text-slate-900">
                      {childCount}
                    </span>
                    <button
                      type="button"
                      disabled={totalTravelers >= remainingSlots}
                      onClick={() => updateParty(adultCount, childCount + 1, infantCount)}
                      className="h-8 w-8 rounded-lg bg-[#103B39] font-bold text-white hover:bg-[#174B4A] disabled:opacity-40 transition flex items-center justify-center cursor-pointer"
                      aria-label="Tăng 1 trẻ em"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Infants */}
                <div className="flex items-center justify-between pt-3">
                  <div>
                    <span className="font-bold text-slate-900 block text-sm">Em bé (dưới 4 tuổi)</span>
                    <span className="text-slate-500 text-[11px]">
                      {infantLine
                        ? infantLine.unitPrice === 0
                          ? 'Miễn phí'
                          : `${formatCurrency(infantLine.unitPrice)} / khách`
                        : selectedSchedule?.infantPrice !== undefined
                          ? selectedSchedule.infantPrice === 0
                            ? 'Miễn phí'
                            : `${formatCurrency(selectedSchedule.infantPrice)} / khách`
                          : selectedSchedule?.price !== undefined
                            ? `${formatCurrency(selectedSchedule.price)} / khách (áp dụng giá người lớn)`
                            : 'Đang tải báo giá…'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={infantCount <= 0}
                      onClick={() => updateParty(adultCount, childCount, Math.max(0, infantCount - 1))}
                      className="h-8 w-8 rounded-lg border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition flex items-center justify-center cursor-pointer"
                      aria-label="Giảm 1 em bé"
                    >
                      –
                    </button>
                    <span className="w-5 text-center font-bold text-sm text-slate-900">
                      {infantCount}
                    </span>
                    <button
                      type="button"
                      disabled={totalTravelers >= remainingSlots}
                      onClick={() => updateParty(adultCount, childCount, infantCount + 1)}
                      className="h-8 w-8 rounded-lg bg-[#103B39] font-bold text-white hover:bg-[#174B4A] disabled:opacity-40 transition flex items-center justify-center cursor-pointer"
                      aria-label="Tăng 1 em bé"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {showPartyResetNotice && (
                <p role="status" className="text-xs text-amber-700">Số khách đã lưu vượt quá số chỗ hiện có nên đã được đặt lại. Vui lòng kiểm tra số khách.</p>
              )}
              {isOverCapacity && (
                <p className="mt-3 text-xs text-red-600 font-semibold">
                  Tổng số khách vượt quá số chỗ trống còn lại ({remainingSlots} chỗ).
                </p>
              )}
            </div>

            {/* Additional Participants Form */}
            {participantSlots.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#103B39] text-base">person_add</span>
                  Thông tin khách đồng hành
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Vui lòng điền đầy đủ thông tin từng khách để in lên vé điện tử và phục vụ check-in.
                </p>

                <div className="space-y-4">
                  {participantSlots.map((slot) => {
                    const info = participantInfoMap[slot.key];
                    const isPhoneRequired = slot.participantType === 'Adult';
                    const nameError = participantErrors[`${slot.key}:fullName`];
                    const phoneError = participantErrors[`${slot.key}:phoneNumber`];
                    const dobError = participantErrors[`${slot.key}:dateOfBirth`];
                    return (
                      <div key={slot.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                            slot.participantType === 'Adult'
                              ? 'bg-[#103B39]'
                              : slot.participantType === 'Child'
                                ? 'bg-amber-500'
                                : 'bg-pink-400'
                          }`}>
                            {slot.participantType === 'Adult' ? 'NL' : slot.participantType === 'Child' ? 'TE' : 'EB'}
                          </span>
                          <span className="text-xs font-bold text-slate-800">{slot.label}</span>
                          <span className="text-[10px] text-slate-400">
                            ({slot.participantType === 'Adult'
                              ? 'Từ 12 tuổi'
                              : slot.participantType === 'Child'
                                ? '4–11 tuổi'
                                : 'Dưới 4 tuổi'})
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <label htmlFor={`participant-name-${slot.key}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Họ và tên *
                            </label>
                            <input
                              id={`participant-name-${slot.key}`}
                              type="text"
                              required
                              value={info?.fullName ?? ''}
                              onChange={(e) => updateParticipant(slot.key, 'fullName', e.target.value)}
                              placeholder={`Nhập họ tên ${slot.label.toLowerCase()}`}
                              aria-invalid={Boolean(nameError)}
                              className={`w-full rounded-xl border px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-1 ${
                                nameError
                                  ? 'border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-500'
                                  : 'border-slate-300 focus:border-[#103B39] focus:ring-[#103B39]'
                              }`}
                            />
                            {nameError && (
                              <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                                {nameError}
                              </p>
                            )}
                          </div>

                          <div>
                            <label htmlFor={`participant-phone-${slot.key}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              {isPhoneRequired ? 'Số điện thoại *' : 'Số điện thoại (không bắt buộc)'}
                            </label>
                            <input
                              id={`participant-phone-${slot.key}`}
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              required={isPhoneRequired}
                              value={info?.phoneNumber ?? ''}
                              onChange={(e) => updateParticipant(slot.key, 'phoneNumber', e.target.value)}
                              placeholder="Ví dụ: 0901234567"
                              aria-invalid={Boolean(phoneError)}
                              className={`w-full rounded-xl border px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-1 ${
                                phoneError
                                  ? 'border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-500'
                                  : 'border-slate-300 focus:border-[#103B39] focus:ring-[#103B39]'
                              }`}
                            />
                            {phoneError && (
                              <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                                {phoneError}
                              </p>
                            )}
                          </div>

                          <div>
                            <label htmlFor={`participant-dob-${slot.key}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Ngày sinh *
                            </label>
                            <input
                              id={`participant-dob-${slot.key}`}
                              type="date"
                              required
                              value={info?.dateOfBirth ?? ''}
                              onChange={(e) => updateParticipant(slot.key, 'dateOfBirth', e.target.value)}
                              aria-invalid={Boolean(dobError)}
                              className={`w-full rounded-xl border px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-1 ${
                                dobError
                                  ? 'border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-500'
                                  : 'border-slate-300 focus:border-[#103B39] focus:ring-[#103B39]'
                              }`}
                            />
                            {dobError && (
                              <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                                {dobError}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Lead Traveler Contact Form */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#103B39] text-base">badge</span>
                Thông tin người đặt (Trưởng đoàn)
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <label htmlFor="lead-traveler-name-input" className="block font-semibold text-slate-700 mb-1">
                    Họ và tên trưởng đoàn *
                  </label>
                  <input
                    ref={leadNameInputRef}
                    id="lead-traveler-name-input"
                    type="text"
                    required
                    value={leadName}
                    onChange={(e) => {
                      setLeadName(e.target.value);
                      clearRequiredFieldError('leadName');
                    }}
                    placeholder="Ví dụ: Nguyễn Minh Phúc"
                    aria-invalid={Boolean(requiredFieldErrors.leadName)}
                    aria-describedby={requiredFieldErrors.leadName ? 'lead-traveler-name-error' : undefined}
                    className={`w-full rounded-xl border px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-1 ${
                      requiredFieldErrors.leadName
                        ? 'border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-500'
                        : 'border-slate-300 focus:border-[#103B39] focus:ring-[#103B39]'
                    }`}
                  />
                  {requiredFieldErrors.leadName && (
                    <p id="lead-traveler-name-error" role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {requiredFieldErrors.leadName}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor={phoneInputId} className="block font-semibold text-slate-700 mb-1">
                    Số điện thoại liên hệ *
                  </label>
                  <input
                    ref={phoneInputRef}
                    id={phoneInputId}
                    type="tel"
                    inputMode="numeric"
                    pattern="0[0-9]{9}"
                    maxLength={10}
                    required
                    value={resolvedLeadPhone}
                    onChange={(e) => {
                      setLeadPhone(e.target.value);
                      clearRequiredFieldError('leadPhone');
                    }}
                    placeholder="Ví dụ: 0905123456"
                    aria-invalid={Boolean(requiredFieldErrors.leadPhone)}
                    aria-describedby={requiredFieldErrors.leadPhone ? `${phoneInputId}-error` : undefined}
                    className={`w-full rounded-xl border px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-1 ${
                      requiredFieldErrors.leadPhone
                        ? 'border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-500'
                        : 'border-slate-300 focus:border-[#103B39] focus:ring-[#103B39]'
                    }`}
                  />
                  {requiredFieldErrors.leadPhone && (
                    <p id={`${phoneInputId}-error`} role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {requiredFieldErrors.leadPhone}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="lead-traveler-email-input" className="block font-semibold text-slate-700 mb-1">
                    Email nhận vé điện tử *
                  </label>
                  <input
                    ref={leadEmailInputRef}
                    id="lead-traveler-email-input"
                    type="email"
                    required
                    value={leadEmail}
                    onChange={(e) => {
                      setLeadEmail(e.target.value);
                      clearRequiredFieldError('leadEmail');
                    }}
                    placeholder="Ví dụ: traveler@tripmate.vn"
                    aria-invalid={Boolean(requiredFieldErrors.leadEmail)}
                    aria-describedby={requiredFieldErrors.leadEmail ? 'lead-traveler-email-error' : undefined}
                    className={`w-full rounded-xl border px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:ring-1 ${
                      requiredFieldErrors.leadEmail
                        ? 'border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-500'
                        : 'border-slate-300 focus:border-[#103B39] focus:ring-[#103B39]'
                    }`}
                  />
                  {requiredFieldErrors.leadEmail && (
                    <p id="lead-traveler-email-error" role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {requiredFieldErrors.leadEmail}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Pricing & Confirmation Box (5 cols) */}
          <div className="space-y-6 lg:col-span-5">
            {/* Coupon Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#103B39] text-base">local_activity</span>
                Mã ưu đãi
              </h3>

              {appliedVoucherCode ? (
                <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs">
                  <div>
                    <span className="font-extrabold text-emerald-800 tracking-wider">
                      {appliedVoucherCode}
                    </span>
                    {appliedVoucherLabel ? (
                      <span className="ml-2 rounded-sm bg-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                        Đã áp dụng
                      </span>
                    ) : (
                      <span className="ml-2 rounded-sm bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Đang kiểm tra…
                      </span>
                    )}
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      Giảm giá do máy chủ tính toán sau khi xác thực mã.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                  >
                    Gỡ bỏ
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <label htmlFor={couponInputId} className="sr-only">Mã ưu đãi</label>
                  <select
                    id={couponInputId}
                    value={selectedCouponCode}
                    disabled={voucherOptions.length === 0}
                    onChange={(event) => setCouponCode(event.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="">
                      {quoteLoading ? 'Đang tải ưu đãi…' : quoteError ? 'Không tải được ưu đãi' : voucherOptions.length ? 'Chọn mã ưu đãi' : 'Chưa có mã phù hợp'}
                    </option>
                    {voucherOptions.map(({ code, label }) => (
                      <option key={code} value={code}>{code} · {label}</option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!selectedCouponCode}
                    className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                  >
                    Áp dụng
                  </button>
                </form>
              )}

              {couponError && (
                <p className="mt-2 text-[11px] text-red-600 font-semibold">{couponError}</p>
              )}
            </div>

            {/* Price Summary Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Chi tiết thanh toán
              </h3>

              <div className="space-y-2 text-xs text-slate-600">
                {effectiveQuote ? (
                  effectiveQuote.priceBreakdown.map((line) => (
                    <div key={line.participantType} className="flex justify-between">
                      <span>
                        {line.participantType === 'Adult'
                          ? 'Người lớn'
                          : line.participantType === 'Child'
                            ? 'Trẻ em'
                            : 'Em bé'}{' '}
                        ({line.quantity} × {formatCurrency(line.unitPrice)})
                      </span>
                      <span className="font-semibold text-slate-900">{formatCurrency(line.lineAmount)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">{quoteLoading ? 'Đang tải báo giá từ máy chủ…' : quoteError ? 'Báo giá không khả dụng.' : 'Không thể báo giá cho lịch khởi hành này.'}</p>
                )}

                {appliedVoucherLabel && (discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>Giảm giá ({appliedVoucherLabel})</span>
                    <span>-{formatCurrency(discountAmount!)}</span>
                  </div>
                )}

                {effectiveQuote?.allowDeposit && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
                    <p className="text-xs font-bold text-[#103B39]">Hình thức thanh toán</p>
                    {effectiveQuote.depositEligible ? (
                      <div className="grid grid-cols-1 gap-2">
                        <label className="flex items-start gap-2 rounded-lg border border-teal-200 bg-white p-2.5 cursor-pointer">
                          <input
                            type="radio"
                            name="booking-payment-plan"
                            value="Deposit"
                            checked={effectivePaymentPlan === 'Deposit'}
                            onChange={() => setPaymentPlan('Deposit')}
                            className="mt-0.5 text-[#103B39] focus:ring-[#103B39]"
                          />
                          <div className="flex-1 text-xs">
                            <div className="flex justify-between font-bold text-[#103B39]">
                              <span>Đặt cọc giữ chỗ ({effectiveQuote.depositPercent}%)</span>
                              <span>{effectiveQuote.depositAmount !== undefined && effectiveQuote.depositAmount !== null ? formatCurrency(effectiveQuote.depositAmount) : '—'}</span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Số dư còn lại {formatCurrency(effectiveQuote.balanceAmount ?? 0)}
                              {effectiveQuote.balanceDueAtUtc ? ` · Tất toán trước ${formatDatetime(effectiveQuote.balanceDueAtUtc)}` : ''}
                            </p>
                          </div>
                        </label>
                        <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 cursor-pointer">
                          <input
                            type="radio"
                            name="booking-payment-plan"
                            value="Full"
                            checked={effectivePaymentPlan === 'Full'}
                            onChange={() => setPaymentPlan('Full')}
                            className="mt-0.5 text-[#103B39] focus:ring-[#103B39]"
                          />
                          <div className="flex-1 text-xs">
                            <div className="flex justify-between font-bold text-slate-900">
                              <span>Thanh toán toàn bộ (100%)</span>
                              <span>{totalAmount === undefined ? '—' : formatCurrency(totalAmount)}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Nhận vé điện tử QR ngay sau khi thanh toán thành công.
                            </p>
                          </div>
                        </label>
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-800 font-medium">
                        Đã qua hạn đặt cọc cho chuyến khởi hành này. Đơn cần thanh toán toàn bộ 100%.
                      </p>
                    )}
                  </div>
                )}

                <div className="border-t border-dashed border-slate-200 pt-3 space-y-1.5">
                  {effectivePaymentPlan === 'Deposit' && (
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Tổng giá trị đơn:</span>
                      <span className="font-semibold text-slate-800">
                        {totalAmount === undefined ? '—' : formatCurrency(totalAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {effectivePaymentPlan === 'Deposit' ? 'Thanh toán cọc hôm nay:' : 'Tổng thanh toán:'}
                    </span>
                    <span className="text-2xl font-black text-[#103B39] inline-flex items-center gap-2">
                      {quoteLoading && (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#103B39] border-t-transparent" />
                      )}
                      {amountDueNow === undefined ? '—' : formatCurrency(amountDueNow)}
                    </span>
                  </div>
                  {effectivePaymentPlan === 'Deposit' && effectiveQuote?.balanceAmount ? (
                    <div className="flex justify-between text-xs text-amber-800 font-semibold">
                      <span>Số dư còn lại:</span>
                      <span>
                        {formatCurrency(effectiveQuote.balanceAmount)}
                        {effectiveQuote.balanceDueAtUtc ? ` (trước ${formatDatetime(effectiveQuote.balanceDueAtUtc)})` : ''}
                      </span>
                    </div>
                  ) : null}
                </div>
                {quoteError && (
                  <p className="text-[11px] text-red-600 font-semibold">{quoteError}</p>
                )}
              </div>

              {selectedSchedule && (() => {
                const notice = buildRefundTierNotice(selectedSchedule.startDatetime);
                if (!notice) return null;
                const tone = notice.tone === 'danger'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : notice.tone === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-teal-200 bg-teal-50/70 text-slate-700';
                return (
                  <div data-testid="refund-tier-notice"
                    className={`rounded-xl border p-3 text-[11px] ${tone}`}>
                    <p className="mb-1 font-bold">Mức hoàn tiền áp dụng cho đơn này</p>
                    <ul className="list-disc space-y-0.5 pl-4">
                      {notice.lines.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </div>
                );
              })()}


              {/* Agreement checkbox */}
              <div className={`rounded-xl border p-3 transition ${requiredFieldErrors.agreedTerms ? 'border-red-500 bg-red-50' : 'border-transparent'}`}>
                <label
                  htmlFor="agreed-terms-checkbox"
                  className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer"
                >
                  <input
                    ref={termsInputRef}
                    id="agreed-terms-checkbox"
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => {
                      setAgreedTerms(e.target.checked);
                      clearRequiredFieldError('agreedTerms');
                    }}
                    aria-invalid={Boolean(requiredFieldErrors.agreedTerms)}
                    aria-describedby={requiredFieldErrors.agreedTerms ? 'agreed-terms-error' : undefined}
                    className={`mt-0.5 h-4 w-4 rounded text-[#103B39] focus:ring-[#103B39] ${requiredFieldErrors.agreedTerms ? 'border-red-500' : 'border-slate-300'}`}
                  />
                  <span>
                    Tôi xác nhận thông tin chính xác và đồng ý với{' '}
                    <Link href="/booking-terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-900 underline">
                      Điều khoản đặt tour &amp; Chính sách hoàn hủy
                    </Link>{' '}
                    của TripMate.
                  </span>
                </label>
                {requiredFieldErrors.agreedTerms && (
                  <p id="agreed-terms-error" role="alert" className="mt-2 text-xs font-medium text-red-600">
                    {requiredFieldErrors.agreedTerms}
                  </p>
                )}
              </div>

              {effectiveQuote?.contract && selectedSchedule && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
                  <button
                    type="button"
                    className="font-semibold text-[#103B39] underline"
                    onClick={() => {
                      setPreviewVersion(effectiveQuote.contract!.acceptanceToken);
                      contractDialog.current?.showModal();
                    }}
                  >
                    Xem hợp đồng lữ hành (PDF)
                  </button>
                  <dialog
                    ref={contractDialog}
                    onClose={() => setPreviewVersion(null)}
                    aria-labelledby="checkout-contract-heading"
                    className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-slate-200 bg-white p-4 shadow-xl backdrop:bg-black/50"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h2 id="checkout-contract-heading" className="font-bold">Hợp đồng lữ hành</h2>
                      <button type="button" onClick={() => contractDialog.current?.close()} className="rounded-lg border px-3 py-2 font-semibold">Đóng</button>
                    </div>
                    {previewVersion === effectiveQuote.contract.acceptanceToken && (
                      <BookingContractPreview
                        url={`/api/v1/traveler/tour-bookings/schedules/${encodeURIComponent(selectedSchedule.scheduleId)}/contract/${encodeURIComponent(effectiveQuote.contract.versionId)}/pdf?format=preview`}
                      />
                    )}
                  </dialog>
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={acceptedContractToken === effectiveQuote.contract.acceptanceToken}
                      onChange={(event) => setAcceptedContractToken(event.target.checked ? effectiveQuote.contract!.acceptanceToken : null)}
                    />
                    Tôi đồng ý giao kết hợp đồng lữ hành với doanh nghiệp tổ chức tour theo thông tin đơn này.
                  </label>
                </div>
              )}
              {/* Submit CTA Button — Demo is read-only (quote preview only); it never creates a
                  real booking, so the button stays disabled and says so explicitly in that mode. */}
              <button
                type="button"
                disabled={
                  isDemo ||
                  isSubmitting ||
                  isOverCapacity ||
                  !selectedSchedule ||
                  !isBookableSchedule(selectedSchedule)
                  ||
                  quoteLoading ||
                  (!!effectiveQuote?.contract && acceptedContractToken !== effectiveQuote.contract.acceptanceToken) ||
                  !effectiveQuote
                }
                onClick={handleCreateBooking}
                className="w-full rounded-xl bg-[#103B39] py-3.5 px-4 text-center text-sm font-bold text-white shadow-md transition hover:bg-[#174B4A] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Đang tạo đơn đặt tour…</span>
                  </>
                ) : isDemo ? (
                  <span>Đặt tour thật không khả dụng ở chế độ Demo</span>
                ) : (
                  <>
                    <span>Tiếp tục thanh toán</span>
                    <span className="material-symbols-outlined text-base">arrow_forward</span>
                  </>
                )}
              </button>

              <p className="text-center text-[11px] text-slate-400">
                Đơn đặt sẽ được tạo ở trạng thái <strong>Chờ thanh toán (Pending Payment)</strong> và giữ chỗ theo thời hạn do máy chủ quy định.
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* UC-27 ends here: a confirmed PendingPayment booking. "Pay now" is the only handoff
           to UC-28 — this view never selects a payment method or calls the gateway itself. */
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <span className="material-symbols-outlined">check_circle</span>
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">Đặt tour thành công</h2>
                <p className="text-xs text-slate-500">Đơn của bạn đang ở trạng thái Chờ thanh toán.</p>
              </div>
            </div>

            <div className="flex items-center justify-between border-y border-slate-100 py-4">
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase">Mã đơn đặt tour</p>
                <p className="text-base font-black font-mono text-slate-900">{createdBooking?.bookingCode}</p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                  {createdBooking?.paymentPlan === 'Deposit' ? 'Chờ thanh toán cọc' : 'Chờ thanh toán'}
                </span>
                <p className="text-2xl font-black text-[#103B39] mt-1">
                  {createdBooking
                    ? formatCurrency(
                        createdBooking.amountDueNow ?? createdBooking.totalAmount,
                        createdBooking.currency,
                      )
                    : '—'}
                </p>
                {createdBooking?.paymentPlan === 'Deposit' && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tổng đơn: {formatCurrency(createdBooking.totalAmount, createdBooking.currency)} · Số dư:{' '}
                    {formatCurrency(createdBooking.balanceAmount ?? 0, createdBooking.currency)}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-4 space-y-1 text-xs text-slate-500">
              {createdBooking && <BookingContractDownload bookingId={createdBooking.bookingId} />}
              {createdBooking?.paymentExpiresAt && (
                <p className="font-semibold text-amber-800">
                  Hạn giữ chỗ thanh toán: {formatDatetime(createdBooking.paymentExpiresAt)}
                </p>
              )}
              {createdBooking?.paymentPlan === 'Deposit' && createdBooking.balanceDueAtUtc && (
                <p className="font-semibold text-[#103B39]">
                  Hạn tất toán số dư: {formatDatetime(createdBooking.balanceDueAtUtc)}
                </p>
              )}
              <p>
                Vui lòng hoàn tất thanh toán trong thời gian giữ chỗ. Số dư và thời hạn chính xác sẽ
                được máy chủ xác nhận lại ở bước thanh toán.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoToPayment}
            className="w-full rounded-xl bg-[#103B39] py-3.5 px-4 text-center text-sm font-bold text-white shadow-md transition hover:bg-[#174B4A] cursor-pointer flex items-center justify-center gap-2"
          >
            <span>Thanh toán ngay</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>
        </div>
      )}
    </div>
  );
}

import React from 'react';
import type { CouponStatus } from '../types/couponLifecycle';
import { couponVi } from '../resources/vi';

interface OperatorCouponStatusBadgeProps {
  status: CouponStatus;
  className?: string;
}

export function OperatorCouponStatusBadge({
  status,
  className = '',
}: OperatorCouponStatusBadgeProps) {
  let label: string = couponVi.statuses.unknown;
  let badgeStyles = 'bg-[#F0EFEA] text-[#5B6E69] border-[#D5DBD6]';
  let dotStyles = 'bg-[#7A8B86]';

  switch (status) {
    case 'Active':
      label = couponVi.statuses.active;
      badgeStyles = 'bg-[#E5F6EF] text-[#0E7A56] border-[#B6E7D3]';
      dotStyles = 'bg-[#0E9F6E]';
      break;
    case 'Scheduled':
      label = couponVi.statuses.scheduled;
      badgeStyles = 'bg-[#E8F1FA] text-[#1D5B96] border-[#BED8F4]';
      dotStyles = 'bg-[#2563EB]';
      break;
    case 'Inactive':
      label = couponVi.statuses.inactive;
      badgeStyles = 'bg-[#FEF3E2] text-[#9A4D08] border-[#F6D6A7]';
      dotStyles = 'bg-[#D97706]';
      break;
    case 'Expired':
      label = couponVi.statuses.expired;
      badgeStyles = 'bg-[#F0EFEA] text-[#5B6E69] border-[#D5DBD6]';
      dotStyles = 'bg-[#7A8B86]';
      break;
  }

  return (
    <span
      className={`inline-flex whitespace-nowrap items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badgeStyles} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyles}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

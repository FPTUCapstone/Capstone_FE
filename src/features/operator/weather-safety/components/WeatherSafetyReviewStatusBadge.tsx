import React from 'react';
import type { WeatherSafetyReviewStatus } from '../types';

interface WeatherSafetyReviewStatusBadgeProps {
  status: WeatherSafetyReviewStatus;
  className?: string;
}

const STATUS_CONFIG: Record<
  WeatherSafetyReviewStatus,
  { label: string; bg: string; text: string; icon: string }
> = {
  PendingAcknowledgement: {
    label: 'Chờ xác nhận',
    bg: 'bg-[#FEF3C7] border border-[#FDE68A]',
    text: 'text-[#92400E]',
    icon: 'hourglass_empty',
  },
  Escalated: {
    label: 'Quá hạn xác nhận',
    bg: 'bg-[#FDECEF] border border-[#F5B5C0]',
    text: 'text-[#C8233F]',
    icon: 'warning',
  },
  Acknowledged: {
    label: 'Đã xem',
    bg: 'bg-[#E5F6EF] border border-[#B6E7D3]',
    text: 'text-[#0E7A56]',
    icon: 'check_circle',
  },
  Closed: {
    label: 'Đã đóng',
    bg: 'bg-[#F1F3F2] border border-[#DCE2DD]',
    text: 'text-[#5B6E69]',
    icon: 'archive',
  },
};

export function WeatherSafetyReviewStatusBadge({
  status,
  className = '',
}: WeatherSafetyReviewStatusBadgeProps) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.Closed;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${config.bg} ${config.text} ${className}`}
      aria-label={`Trạng thái: ${config.label}`}
    >
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
        {config.icon}
      </span>
      <span>{config.label}</span>
    </span>
  );
}

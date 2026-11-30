import React from 'react';
import type { WeatherSafetyReviewStatus } from '../types';

interface ReviewDeadlineProps {
  deadlineUtc: string | null;
  status: WeatherSafetyReviewStatus;
  compact?: boolean;
  className?: string;
}

export function ReviewDeadline({
  deadlineUtc,
  status,
  compact = false,
  className = '',
}: ReviewDeadlineProps) {
  if (!deadlineUtc) {
    return <span className={`text-xs text-[#5B6E69] ${className}`}>Không có hạn xác nhận</span>;
  }

  const isEscalated = status === 'Escalated';
  const formattedDate = new Date(deadlineUtc).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    ...(compact ? {} : { year: 'numeric' }),
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] ${
          isEscalated ? 'font-bold text-[#C8233F]' : 'text-[#5B6E69]'
        } ${className}`}
      >
        <time role="time" dateTime={deadlineUtc}>
          {isEscalated ? `Quá hạn · ${formattedDate}` : formattedDate}
        </time>
      </span>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-1.5 text-xs text-[#5B6E69] ${className}`}>
      <span
        className={`material-symbols-outlined text-[15px] ${
          isEscalated ? 'text-[#B45309]' : 'text-[#5B6E69]'
        }`}
        aria-hidden="true"
      >
        {isEscalated ? 'alarm_on' : 'schedule'}
      </span>
      <span>Hạn xử lý:</span>
      <time role="time" dateTime={deadlineUtc} className="font-medium text-[#1C2928]">
        {formattedDate} (giờ Việt Nam)
      </time>
      {isEscalated && (
        <span className="font-semibold text-[#9F1239]">
          &middot; Quá hạn phản hồi
        </span>
      )}
    </div>
  );
}

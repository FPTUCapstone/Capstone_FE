import type { OpeningHoursStatus, OperatingScheduleDay, PoiFormData, ValidationErrors } from '../types/poi';

const STATUS_OPTIONS: { value: OpeningHoursStatus; label: string; hint: string }[] = [
  { value: 'Verified', label: 'Đã xác minh', hint: 'Giờ do địa điểm hoặc nguồn chính thức công bố.' },
  { value: 'Estimated', label: 'Ước tính', hint: 'Khung giờ TripMate tự đặt, ví dụ cầu hay bãi biển mở tự do.' },
];

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

interface OpeningHoursSectionProps {
  formData: PoiFormData;
  errors: ValidationErrors;
  onChange: (field: keyof PoiFormData, value: unknown) => void;
  disabled?: boolean;
}

export function OpeningHoursSection({ formData, errors, onChange, disabled }: OpeningHoursSectionProps) {
  const handleDayChange = (index: number, updatedFields: Partial<OperatingScheduleDay>) => {
    const updated = formData.operating_schedule.map((item, i) => (i === index ? { ...item, ...updatedFields } : item));
    onChange('operating_schedule', updated);
  };

  const handleApplyMonToAll = () => {
    const monday = formData.operating_schedule.find(day => day.day_of_week === 1);
    if (!monday) return;
    const updated = formData.operating_schedule.map((item) => ({
      ...item,
      open_time: monday.open_time,
      close_time: monday.close_time,
      is_open: monday.is_open,
      break_start: monday.break_start,
      break_end: monday.break_end,
    }));
    onChange('operating_schedule', updated);
  };

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-[#DCE2DD] relative">
      <div className="flex items-center justify-between pb-3 border-b border-[#F7F5EF] mb-4">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#174B4A] text-xl">schedule</span>
          <h2 className="text-sm sm:text-base text-[#1C2928] font-bold">5. Giờ mở cửa</h2>
        </div>
        <button
          type="button"
          disabled={disabled || formData.operating_schedule.length === 0}
          onClick={handleApplyMonToAll}
          className="text-[11px] font-semibold text-[#174B4A] hover:underline disabled:opacity-50"
        >
          Áp dụng cho tất cả
        </button>
      </div>

      <label className="flex items-center gap-2 text-xs sm:text-sm mb-3 min-h-8 cursor-pointer text-[#1C2928]">
        <input
          type="checkbox"
          disabled={disabled}
          checked={formData.operating_schedule.length > 0}
          onChange={event => onChange('operating_schedule', event.target.checked ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((name, index) => ({ day_name: name, day_of_week: (index + 1) % 7, is_open: true, open_time: '07:00', close_time: '17:30' })) : [])}
          className="rounded border-[#DCE2DD] text-[#174B4A] focus:ring-[#174B4A]"
        />
        <span>Thêm giờ mở cửa (không bắt buộc)</span>
      </label>
      {errors.operating_schedule ? <p className="text-xs text-red-600 mb-3">{errors.operating_schedule}</p> : null}

      {formData.operating_schedule.length > 0 ? (
        <fieldset className="mb-3" aria-describedby={errors.opening_hours_status ? 'poi-hours-status-error' : undefined}>
          <legend className="text-xs font-semibold text-[#1C2928] mb-1.5">Nguồn giờ mở cửa</legend>
          <div className="flex flex-wrap gap-2">
            {STATUS_OPTIONS.map(option => (
              <label
                key={option.value}
                className={`flex-1 min-w-[180px] cursor-pointer rounded-xl border p-2.5 text-xs ${
                  (formData.opening_hours_status ?? 'Verified') === option.value
                    ? 'border-[#174B4A] bg-[#E8F0EA]'
                    : 'border-[#DCE2DD] bg-white'
                }`}
              >
                <span className="flex items-center gap-2 font-semibold text-[#1C2928]">
                  <input
                    type="radio"
                    name="opening_hours_status"
                    value={option.value}
                    disabled={disabled}
                    checked={(formData.opening_hours_status ?? 'Verified') === option.value}
                    aria-label={option.label}
                    aria-describedby={`poi-hours-status-${option.value}-hint`}
                    onChange={() => onChange('opening_hours_status', option.value)}
                    className="text-[#174B4A] focus:ring-[#174B4A]"
                  />
                  {option.label}
                </span>
                <span id={`poi-hours-status-${option.value}-hint`} className="mt-1 block text-[11px] text-[#5B6E69]">{option.hint}</span>
              </label>
            ))}
          </div>
          {errors.opening_hours_status ? (
            <p id="poi-hours-status-error" className="text-xs text-red-600 mt-1">{errors.opening_hours_status}</p>
          ) : null}
        </fieldset>
      ) : null}

      {/* Schedule Day Rows */}
      <div className="space-y-2">
        {formData.operating_schedule.map((day, idx) => (
          <div
            key={day.day_name}
            className={`flex flex-wrap items-center justify-between p-2 sm:p-2.5 rounded-xl border transition-colors gap-2 ${
              day.is_open ? 'bg-[#F7F5EF] border-[#DCE2DD]' : 'bg-[#DCE2DD]/40 border-[#DCE2DD] opacity-60'
            }`}
          >
            <span className="font-semibold text-[#1C2928] text-xs w-10 sm:w-12">
              {day.day_of_week === 0 ? 'CN' : `T${day.day_of_week + 1}`}
            </span>

            <div className="flex items-center gap-1.5 flex-1 justify-center max-w-[200px] sm:max-w-none">
              <input
                type="time"
                step="1"
                aria-label={`${WEEKDAYS[day.day_of_week] ?? day.day_name} giờ mở cửa`}
                aria-invalid={Boolean(errors[`operating_schedule.${day.day_of_week}`])}
                aria-describedby={errors[`operating_schedule.${day.day_of_week}`] ? `poi-hours-${idx}-error` : undefined}
                disabled={disabled || !day.is_open}
                value={day.open_time}
                onChange={(e) => handleDayChange(idx, { open_time: e.target.value })}
                className="h-8 px-1.5 sm:px-2 rounded-lg bg-white text-[#1C2928] font-mono text-xs border border-[#DCE2DD] focus:border-[#174B4A] focus:ring-1 focus:ring-[#174B4A] outline-none text-center font-medium w-20 sm:w-24 disabled:opacity-50"
              />
              <span className="text-[#5B6E69] text-xs">-</span>
              <input
                type="time"
                step="1"
                aria-label={`${WEEKDAYS[day.day_of_week] ?? day.day_name} giờ đóng cửa`}
                aria-invalid={Boolean(errors[`operating_schedule.${day.day_of_week}`])}
                aria-describedby={errors[`operating_schedule.${day.day_of_week}`] ? `poi-hours-${idx}-error` : undefined}
                disabled={disabled || !day.is_open}
                value={day.close_time}
                onChange={(e) => handleDayChange(idx, { close_time: e.target.value })}
                className="h-8 px-1.5 sm:px-2 rounded-lg bg-white text-[#1C2928] font-mono text-xs border border-[#DCE2DD] focus:border-[#174B4A] focus:ring-1 focus:ring-[#174B4A] outline-none text-center font-medium w-20 sm:w-24 disabled:opacity-50"
              />
            </div>

            <button
              type="button"
              disabled={disabled}
              onClick={() => handleDayChange(idx, { is_open: !day.is_open })}
              className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all shrink-0 ${
                day.is_open
                  ? 'bg-[#E8F0EA] text-[#174B4A] hover:bg-[#D5E4D8]'
                  : 'bg-[#DCE2DD] text-[#5B6E69] hover:bg-[#DCE2DD]'
              }`}
            >
              {day.is_open ? 'Mở cửa' : 'Đóng cửa'}
            </button>
            {day.is_open ? (
              <div className="flex w-full flex-wrap items-center gap-1.5 pl-10 sm:pl-12 text-[11px] text-[#5B6E69]">
                <span>Nghỉ trưa (nếu có):</span>
                <input
                  type="time"
                  aria-label={`${WEEKDAYS[day.day_of_week] ?? day.day_name} nghỉ trưa từ`}
                  disabled={disabled}
                  value={day.break_start ?? ''}
                  onChange={(e) => handleDayChange(idx, { break_start: e.target.value })}
                  className="h-7 w-20 rounded-lg border border-[#DCE2DD] bg-white px-1.5 text-center font-mono text-xs text-[#1C2928] outline-none focus:border-[#174B4A] focus:ring-1 focus:ring-[#174B4A] disabled:opacity-50"
                />
                <span>-</span>
                <input
                  type="time"
                  aria-label={`${WEEKDAYS[day.day_of_week] ?? day.day_name} nghỉ trưa đến`}
                  disabled={disabled}
                  value={day.break_end ?? ''}
                  onChange={(e) => handleDayChange(idx, { break_end: e.target.value })}
                  className="h-7 w-20 rounded-lg border border-[#DCE2DD] bg-white px-1.5 text-center font-mono text-xs text-[#1C2928] outline-none focus:border-[#174B4A] focus:ring-1 focus:ring-[#174B4A] disabled:opacity-50"
                />
              </div>
            ) : null}
            {errors[`operating_schedule.${day.day_of_week}`] ? (
              <p id={`poi-hours-${idx}-error`} className="w-full text-xs text-red-600 mt-1">{errors[`operating_schedule.${day.day_of_week}`]}</p>
            ) : null}
          </div>
        ))}
      </div>
      <p className="text-[10px] text-[#5B6E69] mt-3">Không hỗ trợ giờ qua đêm. Thời gian phải nằm trong khoảng 00:00–23:59.</p>
    </section>
  );
}

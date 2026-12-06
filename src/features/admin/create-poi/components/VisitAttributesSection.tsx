import type { EnvironmentSetting, PoiFormData, ValidationErrors } from '../types/poi';

interface VisitAttributesSectionProps {
  formData: PoiFormData;
  errors: ValidationErrors;
  onChange: (field: keyof PoiFormData, value: unknown) => void;
  disabled?: boolean;
}

const ENVIRONMENT_OPTIONS: { value: EnvironmentSetting; label: string }[] = [
  { value: 'Indoor', label: 'Trong nhà' },
  { value: 'Outdoor', label: 'Ngoài trời' },
  { value: 'Mixed', label: 'Kết hợp' },
];

export function VisitAttributesSection({ formData, errors, onChange, disabled }: VisitAttributesSectionProps) {
  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-[#DCE2DD] relative">
      <div className="flex items-center justify-between pb-3 border-b border-[#F7F5EF] mb-4">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#174B4A] text-xl">tune</span>
          <h2 className="text-sm sm:text-base text-[#1C2928] font-bold">3. Đặc điểm tham quan</h2>
        </div>
        <span className="text-[11px] text-[#5B6E69] font-medium">Thông tin ước tính thời lượng lịch trình</span>
      </div>

      <div className="space-y-5">
        {/* Indoor / Outdoor Segmented Control */}
        <div>
          <label className="text-xs font-semibold text-[#1C2928] block mb-2">
            Không gian tham quan <span className="text-red-600">*</span>
          </label>
          <div className="grid grid-cols-3 gap-2 bg-[#F7F5EF] p-1.5 rounded-xl border border-[#DCE2DD]">
            {ENVIRONMENT_OPTIONS.map(({ value, label }) => {
              const isSelected = formData.environment_setting === value;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange('environment_setting', value)}
                  aria-pressed={isSelected}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all text-center flex items-center justify-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#174B4A] text-white shadow-xs'
                      : 'text-[#1C2928]/70 hover:text-[#1C2928]'
                  }`}
                >
                  {value === 'Mixed' ? (
                    <span className="material-symbols-outlined text-[16px]">wb_twilight</span>
                  ) : null}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration & Shelter Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Average Visit Duration */}
          <div>
            <label className="text-xs font-semibold text-[#1C2928] block mb-1.5" htmlFor="poi-duration">
              Thời lượng tham quan trung bình (phút)
            </label>
            <div className="relative">
              <input
                id="poi-duration"
                type="number"
                min="1"
                max="2147483647"
                step="1"
                aria-invalid={Boolean(errors.avg_visit_duration_minutes)}
                disabled={disabled}
                value={formData.avg_visit_duration_minutes}
                onChange={(e) => onChange('avg_visit_duration_minutes', e.target.value)}
                placeholder="60 (mặc định)"
                className={`w-full pl-3.5 pr-14 py-2.5 rounded-lg bg-[#F7F5EF] text-[#1C2928] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 focus:border-[#174B4A] transition-all border ${
                  errors.avg_visit_duration_minutes ? 'border-red-500 bg-red-50/50' : 'border-[#DCE2DD]'
                }`}
              />
              <span className="absolute right-3.5 top-2.5 text-xs text-[#5B6E69] font-medium">phút</span>
            </div>
            {errors.avg_visit_duration_minutes ? (
              <p className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium">
                <span className="material-symbols-outlined text-[16px]">error</span>
                <span>{errors.avg_visit_duration_minutes}</span>
              </p>
            ) : (
              <p className="text-[11px] text-[#5B6E69] mt-1">Không bắt buộc. Để trống để dùng 60 phút.</p>
            )}
          </div>

          {/* Shelter Available Toggle */}
          <div className="flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-[#1C2928] mb-0.5 block">
                Có mái che
              </p>
              <p className="text-[11px] text-[#5B6E69] mb-2">Có chỗ trú khi mưa hoặc nắng nóng</p>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#F7F5EF] border border-[#DCE2DD]">
              <label htmlFor="shelter-toggle" className="text-xs text-[#1C2928] font-medium cursor-pointer">Có mái che tại địa điểm</label>
              <label htmlFor="shelter-toggle" className="relative inline-flex items-center cursor-pointer">
                <input
                  id="shelter-toggle"
                  type="checkbox"
                  disabled={disabled}
                  checked={formData.has_shelter}
                  onChange={(e) => onChange('has_shelter', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-[#DCE2DD] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#174B4A]" />
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

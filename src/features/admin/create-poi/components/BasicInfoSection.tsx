import type { CatalogueOption, PoiFormData, ValidationErrors } from '../types/poi';

interface BasicInfoSectionProps {
  categories: CatalogueOption[];
  formData: PoiFormData;
  errors: ValidationErrors;
  onChange: (field: keyof PoiFormData, value: unknown) => void;
  disabled?: boolean;
  /** Locks only the category select (UC-52: POI with provider link or commercial services). */
  categoryDisabled?: boolean;
}

export function BasicInfoSection({ formData, errors, onChange, disabled, categories, categoryDisabled = false }: BasicInfoSectionProps) {
  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-[#DCE2DD] relative">
      <div className="flex items-center justify-between pb-3 border-b border-[#F7F5EF]">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#174B4A] text-xl">info</span>
          <h2 className="text-sm sm:text-base text-[#1C2928] font-bold">1. Thông tin cơ bản</h2>
        </div>
        <span className="text-[11px] text-[#5B6E69] font-medium">Thông tin bắt buộc</span>
      </div>

      <div className="space-y-4 pt-4">
        {/* Name Input */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#1C2928]" htmlFor="poi-name">
              Tên địa điểm <span className="text-red-600">*</span>
            </label>
            <span className="text-xs text-[#5B6E69] font-mono" id="name-counter">
              {formData.name.length}/200
            </span>
          </div>
          <div className="relative">
            <input
              id="poi-name"
              type="text"
              disabled={disabled}
              maxLength={200}
              value={formData.name}
              onChange={(e) => onChange('name', e.target.value)}
              placeholder="VD: Ngũ Hành Sơn, Sun World Bà Nà Hills"
              aria-invalid={Boolean(errors.name)}
              className={`w-full px-3.5 py-2.5 rounded-lg bg-[#F7F5EF] text-[#1C2928] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 focus:border-[#174B4A] transition-all placeholder:text-[#5B6E69]/70 border ${
                errors.name ? 'border-red-500 bg-red-50/50' : 'border-[#DCE2DD]'
              }`}
            />
          </div>
          {errors.name ? (
            <p className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{errors.name}</span>
            </p>
          ) : null}
        </div>

        {/* Category Searchable Select */}
        <div>
          <label className="text-xs font-semibold text-[#1C2928] block mb-1.5" htmlFor="poi-category">
            Danh mục <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#5B6E69]">
              <span className="material-symbols-outlined text-[20px]">category</span>
            </div>
            <select
              id="poi-category"
              disabled={disabled || categoryDisabled}
              value={formData.category_id}
              onChange={(e) => onChange('category_id', e.target.value)}
              aria-invalid={Boolean(errors.category_id)}
              className={`w-full pl-10 pr-10 py-2.5 rounded-lg bg-[#F7F5EF] text-[#1C2928] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 focus:border-[#174B4A] transition-all cursor-pointer appearance-none border ${
                errors.category_id ? 'border-red-500 bg-red-50/50' : 'border-[#DCE2DD]'
              }`}
            >
              <option value="">Tìm và chọn danh mục...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#5B6E69]">
              <span className="material-symbols-outlined text-[20px]">expand_more</span>
            </div>
          </div>
          {errors.category_id ? (
            <p className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{errors.category_id}</span>
            </p>
          ) : null}
        </div>

        {/* Description Textarea */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-[#1C2928]" htmlFor="poi-desc">
              Mô tả <span className="text-[#5B6E69] text-xs font-normal">(Không bắt buộc)</span>
            </label>
            <span className="text-xs text-[#5B6E69] font-mono" id="desc-counter">
              {formData.description.length}/2000
            </span>
          </div>
          <textarea
            id="poi-desc"
            rows={3}
            disabled={disabled}
            maxLength={2000}
            value={formData.description}
            onChange={(e) => onChange('description', e.target.value)}
            placeholder="Mô tả ngắn về địa điểm để hỗ trợ lập lịch trình và chỉ đường..."
            aria-invalid={Boolean(errors.description)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F5EF] text-[#1C2928] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 focus:border-[#174B4A] transition-all placeholder:text-[#5B6E69]/70 resize-none border border-[#DCE2DD]"
          />
        </div>

        {errors.description ? <p className="text-xs text-red-600">{errors.description}</p> : null}
        {/* Address Input */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-[#1C2928]" htmlFor="poi-address">
              Địa chỉ <span className="text-[#5B6E69] text-xs font-normal">(Không bắt buộc)</span>
            </label>
            <span className="text-xs text-[#5B6E69] font-mono" id="address-counter">
              {formData.address.length}/400
            </span>
          </div>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#5B6E69]">
              <span className="material-symbols-outlined text-[20px]">location_on</span>
            </div>
            <input
              id="poi-address"
              type="text"
              disabled={disabled}
              maxLength={400}
              value={formData.address}
              onChange={(e) => onChange('address', e.target.value)}
              placeholder="Tên đường, quận/huyện, thành phố..."
              aria-invalid={Boolean(errors.address)}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#F7F5EF] text-[#1C2928] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 focus:border-[#174B4A] transition-all placeholder:text-[#5B6E69]/70 border border-[#DCE2DD]"
            />
          </div>
        </div>
        {errors.address ? <p className="text-xs text-red-600">{errors.address}</p> : null}
      </div>
    </section>
  );
}

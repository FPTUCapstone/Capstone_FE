import type { PoiFormData } from '../types/poi';

interface PoiSummaryReadinessCardProps {
  formData: PoiFormData;
}

export function PoiSummaryReadinessCard({ formData }: PoiSummaryReadinessCardProps) {
  const hasCoords = String(formData.latitude).trim() !== '' && String(formData.longitude).trim() !== '' && Number.isFinite(Number(formData.latitude)) && Math.abs(Number(formData.latitude)) <= 90 && Number.isFinite(Number(formData.longitude)) && Math.abs(Number(formData.longitude)) <= 180;
  const hasMetadata = Boolean(formData.name.trim() && formData.category_id);
  const hasSchedule = formData.operating_schedule.length === 7;

  return (
    <section className="bg-white rounded-2xl p-6 shadow-xs border border-[#DCE2DD] relative">
      <div className="flex items-center justify-between pb-3 border-b border-[#F7F5EF]">
        <h2 className="text-base font-semibold text-[#1C2928]">Tóm tắt thông tin địa điểm</h2>
        <span className="w-2.5 h-2.5 rounded-full bg-[#5B6E69] animate-pulse"></span>
      </div>

      {/* Trạng thái ban đầu */}
      <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#DCE2DD] flex items-center justify-between gap-2 mt-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-3 h-3 shrink-0 rounded-full bg-[#174B4A]"></div>
          <span className="text-xs font-semibold text-[#1C2928]">Trạng thái ban đầu</span>
        </div>
        <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[#E8F0EA] text-[#174B4A] text-xs font-semibold border border-[#D0DFD6]">
          Hoạt động sau khi tạo
        </span>
      </div>

      {/* Scores Note */}
      <div className="mt-4 space-y-3">
        <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F7F5EF] border border-[#DCE2DD]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-[#5B6E69]">landscape</span>
            <span className="text-sm text-[#1C2928]">Điểm cảnh quan</span>
          </div>
          <span className="shrink-0 whitespace-nowrap text-xs italic bg-[#DCE2DD] px-2 py-0.5 rounded text-[#5B6E69] font-medium">
            Chưa có
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F7F5EF] border border-[#DCE2DD]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-[#5B6E69]">photo_camera</span>
            <span className="text-sm text-[#1C2928]">Điểm hình ảnh</span>
          </div>
          <span className="shrink-0 whitespace-nowrap text-xs italic bg-[#DCE2DD] px-2 py-0.5 rounded text-[#5B6E69] font-medium">
            Chưa có
          </span>
        </div>
      </div>

      <p className="text-xs text-[#5B6E69] mt-3 leading-relaxed">
        Điểm đánh giá được bổ sung sau khi tạo địa điểm.
      </p>

      {/* Kiểm tra thông tin */}
      <div className="mt-5 border-t border-[#F7F5EF] pt-4">
        <div className="text-[10px] uppercase tracking-wider text-[#5B6E69] font-bold mb-3">
          READINESS CHECKLIST
        </div>
        <ul className="space-y-2.5 text-xs font-medium">
          <li className="flex items-center gap-2.5">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${hasCoords ? 'bg-[#E8F0EA] text-[#174B4A]' : 'bg-[#DCE2DD] text-[#5B6E69]'}`}>
              ✓
            </span>
            <span className={hasCoords ? 'text-[#1C2928] font-semibold' : 'text-[#5B6E69]'}>
              Tọa độ nằm trong phạm vi hợp lệ
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${hasMetadata ? 'bg-[#E8F0EA] text-[#174B4A]' : 'bg-[#DCE2DD] text-[#5B6E69]'}`}>
              ✓
            </span>
            <span className={hasMetadata ? 'text-[#1C2928] font-semibold' : 'text-[#5B6E69]'}>
              Đã nhập tên và chọn danh mục
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${hasSchedule ? 'bg-[#E8F0EA] text-[#174B4A]' : 'bg-[#DCE2DD] text-[#5B6E69]'}`}>
              ✓
            </span>
            <span className={hasSchedule ? 'text-[#1C2928] font-semibold' : 'text-[#5B6E69]'}>
              {hasSchedule ? '7-day operating schedule supplied' : 'Giờ mở cửa không bắt buộc'}
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}

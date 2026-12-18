export function PoiListSkeleton() {
  return (
    <div className="space-y-4" aria-label="Đang tải địa điểm" aria-busy="true">
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="flex animate-pulse flex-col overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white sm:flex-row"
        >
          <div className="aspect-[16/10] w-full shrink-0 bg-[#E6ECE9] sm:aspect-auto sm:h-40 sm:w-44 xl:w-52" />
          <div className="flex flex-1 flex-col justify-between p-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="h-5 w-24 rounded-md bg-[#E8F0EA]" />
                <div className="h-5 w-12 rounded-md bg-[#F2EFE8]" />
              </div>
              <div className="h-5 w-3/4 rounded bg-[#E4E9EB]" />
              <div className="h-3.5 w-5/6 rounded bg-[#EDF0F1]" />
              <div className="flex gap-1.5 pt-1">
                <div className="h-5 w-14 rounded-md bg-[#F2EFE8]" />
                <div className="h-5 w-20 rounded-md bg-[#F2EFE8]" />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[#ECEEEB] pt-3">
              <div className="h-3.5 w-24 rounded bg-[#EDF0F1]" />
              <div className="h-8 w-24 rounded-lg bg-[#E4E9EB]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  onReset: () => void;
  onRemoveOpenNow?: () => void;
  onExpandRadius?: () => void;
}

export function PoiEmptyState({ onReset, onRemoveOpenNow, onExpandRadius }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-[#bfcdd2] bg-white px-5 py-14 text-center">
      <span className="text-4xl" aria-hidden="true">⌕</span>
      <h2 className="mt-4 text-2xl font-black text-[#1C2928]">Không tìm thấy địa điểm phù hợp</h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#5c6970]">Không có điểm tham quan nào khớp với từ khóa hoặc bộ lọc hiện tại.</p>
      <div className="flex flex-wrap justify-center gap-3 text-sm font-bold text-[#174B4A]">
        {onRemoveOpenNow && <button className="min-h-11 underline" type="button" onClick={onRemoveOpenNow}>Bỏ lọc đang mở cửa</button>}
        {onExpandRadius && <button className="min-h-11 underline" type="button" onClick={onExpandRadius}>Mở rộng bán kính</button>}
      </div>
      <button type="button" onClick={onReset} className="mt-6 min-h-11 rounded-xl bg-[#103B39] px-5 text-sm font-bold text-white hover:bg-[#174B4A]">
        Đặt lại tìm kiếm và bộ lọc
      </button>
    </div>
  );
}

interface ErrorStateProps {
  onRetry: () => void;
}

export function PoiErrorState({ onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className="rounded-2xl border border-[#f3c7c3] bg-[#fff5f3] px-5 py-14 text-center">
      <span className="text-4xl text-[#b42318]" aria-hidden="true">!</span>
      <h2 className="mt-4 text-2xl font-black text-[#7a1b14]">Không thể tải danh sách địa điểm</h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#7a403c]">Máy chủ khám phá đang gián đoạn hoặc thiết bị mất kết nối mạng.</p>
      <button type="button" onClick={onRetry} className="mt-6 min-h-11 rounded-xl bg-[#b42318] px-5 text-sm font-bold text-white hover:bg-[#8f1912]">
        Thử lại kết nối
      </button>
    </div>
  );
}

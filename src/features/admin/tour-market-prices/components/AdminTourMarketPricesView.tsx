'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

import {
  describePositionHeadline,
  describeReferenceDelta,
  formatObservedDate,
  isSafeExternalHttpUrl,
} from '@/features/public/tours/utils/tourMarketComparison';
import { formatVndPrice } from '@/features/public/tours/utils/tourQuery';

import {
  createAdminTourMarketPrice,
  deleteAdminTourMarketPrice,
  getAdminTourMarketPrices,
  listAdminTourMarketPrices,
  updateAdminTourMarketPrice,
} from '../services/adminTourMarketPriceApi';
import type {
  AdminTourMarketPriceListItemDto,
  AdminTourMarketPriceReferenceDto,
  AdminTourMarketPricesDto,
  PagedAdminTourMarketPriceListDto,
} from '../types';

const PRESET_SOURCES = ['Klook', 'Traveloka', 'iVIVU', 'GetYourGuide', 'Vietravel', 'Saigontourist', 'Viator'];

interface FormState {
  referenceId: string | null;
  sourceName: string;
  externalTourTitle: string;
  externalUrl: string;
  priceVnd: string;
  durationDays: string;
  inclusionsSummary: string;
  notes: string;
  observedDate: string;
  isActive: boolean;
}

function todayDateInput(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyForm(defaultDurationDays = 1): FormState {
  return {
    referenceId: null,
    sourceName: 'Klook',
    externalTourTitle: '',
    externalUrl: '',
    priceVnd: '',
    durationDays: String(Math.max(1, defaultDurationDays)),
    inclusionsSummary: '',
    notes: '',
    observedDate: todayDateInput(),
    isActive: true,
  };
}

function formFromReference(ref: AdminTourMarketPriceReferenceDto): FormState {
  return {
    referenceId: ref.referenceId,
    sourceName: ref.sourceName,
    externalTourTitle: ref.externalTourTitle,
    externalUrl: ref.externalUrl,
    priceVnd: String(ref.priceVnd),
    durationDays: String(ref.durationDays),
    inclusionsSummary: ref.inclusionsSummary ?? '',
    notes: ref.notes ?? '',
    observedDate: ref.observedAtUtc ? ref.observedAtUtc.slice(0, 10) : todayDateInput(),
    isActive: ref.isActive,
  };
}

function positionBadge(position: string): { label: string; className: string } {
  switch (position) {
    case 'Cheaper':
      return { label: 'Rẻ hơn thị trường', className: 'bg-[#E8F0EA] text-[#103B39] border-[#C2D6CC]' };
    case 'Similar':
      return { label: 'Ngang thị trường', className: 'bg-slate-100 text-slate-700 border-slate-200' };
    case 'Higher':
      return { label: 'Cao hơn thị trường', className: 'bg-[#FEF3E2] text-[#995436] border-amber-200' };
    default:
      return { label: 'Chưa có nguồn', className: 'bg-slate-50 text-slate-500 border-slate-200' };
  }
}

export function AdminTourMarketPricesView() {
  const [keyword, setKeyword] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [page, setPage] = useState(1);

  const [listState, setListState] = useState<
    | { key: string; status: 'success'; data: PagedAdminTourMarketPriceListDto }
    | { key: string; status: 'error'; error: string }
    | null
  >(null);

  const [selectedTourId, setSelectedTourId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<
    | { key: string; status: 'success'; data: AdminTourMarketPricesDto }
    | { key: string; status: 'error'; error: string }
    | null
  >(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(() => emptyForm(1));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const listKey = `${keyword}|${onlyMissing}|${page}|${refreshTick}`;

  useEffect(() => {
    const controller = new AbortController();
    listAdminTourMarketPrices({ keyword, onlyMissing, page, pageSize: 15 }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setListState({ key: listKey, status: 'success', data });
        setSelectedTourId((current) => {
          if (current && data.items.some((item) => item.tourId === current)) return current;
          return data.items[0]?.tourId ?? null;
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setListState({
          key: listKey,
          status: 'error',
          error: err instanceof Error ? err.message : 'Không thể tải danh sách tour.',
        });
      });
    return () => controller.abort();
  }, [keyword, onlyMissing, page, listKey]);

  const listData = listState?.status === 'success' ? listState.data : null;
  const listError = listState?.key === listKey && listState.status === 'error' ? listState.error : null;
  const listLoading = listData === null && listState?.key !== listKey;

  const detailKey = selectedTourId ? `${selectedTourId}|${refreshTick}` : '';

  useEffect(() => {
    if (!selectedTourId || !detailKey) return;

    const controller = new AbortController();
    getAdminTourMarketPrices(selectedTourId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetailState({ key: detailKey, status: 'success', data });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setDetailState({
          key: detailKey,
          status: 'error',
          error: err instanceof Error ? err.message : 'Không thể tải dữ liệu đối chiếu.',
        });
      });

    return () => controller.abort();
  }, [selectedTourId, detailKey]);

  const activeDetailState = detailKey && detailState?.key === detailKey ? detailState : null;
  const sameTourDetail = detailState?.status === 'success' && detailState.data.tourId === selectedTourId
    ? detailState.data
    : null;
  const detail = activeDetailState?.status === 'success' ? activeDetailState.data : sameTourDetail;
  const detailError = mutationError ?? (activeDetailState?.status === 'error' ? activeDetailState.error : null);
  const detailLoading = Boolean(detailKey) && detail === null && activeDetailState === null;

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setKeyword(searchDraft.trim());
  }

  function openCreateForm() {
    setForm(emptyForm(detail?.durationDays ?? 1));
    setFormError(null);
    setFeedback(null);
    setFormOpen(true);
  }

  function openEditForm(ref: AdminTourMarketPriceReferenceDto) {
    setForm(formFromReference(ref));
    setFormError(null);
    setFeedback(null);
    setFormOpen(true);
  }

  async function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;

    const cleanSource = form.sourceName.trim();
    const cleanTitle = form.externalTourTitle.trim();
    const cleanUrl = form.externalUrl.trim();
    const parsedPrice = Number(form.priceVnd.replace(/[^\d]/g, ''));
    const parsedDays = Number(form.durationDays);

    if (!cleanSource) {
      setFormError('Vui lòng nhập tên nền tảng hoặc đơn vị bán tour.');
      return;
    }
    if (!cleanTitle) {
      setFormError('Vui lòng nhập tên gói tour đối chiếu.');
      return;
    }
    if (!isSafeExternalHttpUrl(cleanUrl)) {
      setFormError('Đường dẫn nguồn phải bắt đầu bằng https:// hoặc http:// và hợp lệ.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Giá tham chiếu phải là số nguyên dương (VNĐ).');
      return;
    }
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 60) {
      setFormError('Thời lượng phải từ 1 đến 60 ngày.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setFeedback(null);

    const payload = {
      sourceName: cleanSource,
      externalTourTitle: cleanTitle,
      externalUrl: cleanUrl,
      priceVnd: parsedPrice,
      durationDays: parsedDays,
      inclusionsSummary: form.inclusionsSummary.trim() || null,
      notes: form.notes.trim() || null,
      observedAtUtc: form.observedDate ? `${form.observedDate}T09:00:00Z` : null,
      isActive: form.isActive,
    };

    try {
      if (form.referenceId) {
        await updateAdminTourMarketPrice(detail.tourId, form.referenceId, payload);
        setFeedback('Đã cập nhật nguồn giá đối chiếu thành công.');
      } else {
        await createAdminTourMarketPrice(detail.tourId, payload);
        setFeedback('Đã thêm nguồn giá đối chiếu mới thành công.');
      }
      setFormOpen(false);
      setRefreshTick((tick) => tick + 1);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu nguồn giá đối chiếu.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(ref: AdminTourMarketPriceReferenceDto) {
    if (!detail) return;
    setDeletingId(ref.referenceId);
    setFeedback(null);
    setMutationError(null);
    try {
      await deleteAdminTourMarketPrice(detail.tourId, ref.referenceId);
      setFeedback(`Đã xóa nguồn giá từ ${ref.sourceName}.`);
      setRefreshTick((tick) => tick + 1);
    } catch (err: unknown) {
      setMutationError(err instanceof Error ? err.message : 'Không thể xóa nguồn giá đối chiếu.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleToggleActive(ref: AdminTourMarketPriceReferenceDto) {
    if (!detail) return;
    setFeedback(null);
    setMutationError(null);
    try {
      await updateAdminTourMarketPrice(detail.tourId, ref.referenceId, {
        sourceName: ref.sourceName,
        externalTourTitle: ref.externalTourTitle,
        externalUrl: ref.externalUrl,
        priceVnd: ref.priceVnd,
        durationDays: ref.durationDays,
        inclusionsSummary: ref.inclusionsSummary,
        notes: ref.notes,
        observedAtUtc: ref.observedAtUtc,
        isActive: !ref.isActive,
      });
      setFeedback(
        !ref.isActive
          ? `Đã bật hiển thị công khai cho nguồn ${ref.sourceName}.`
          : `Đã ẩn nguồn ${ref.sourceName} khỏi giao diện khách.`,
      );
      setRefreshTick((tick) => tick + 1);
    } catch (err: unknown) {
      setMutationError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái hiển thị.');
    }
  }

  const headline = detail ? describePositionHeadline(detail.summary) : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#174B4A]">
            Quản lý so sánh giá thị trường
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#1C2928]">
            Giá tour đối chiếu từ các nơi bán khác
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#5B6E69]">
            Quản lý mức giá tham chiếu đã kiểm chứng từ Klook, Traveloka, iVIVU, GetYourGuide, Vietravel hoặc các hãng
            lữ hành khác cho từng tour trên TripMate. Dữ liệu đang bật sẽ hiển thị trực tiếp cho du khách tại trang danh
            sách và chi tiết tour.
          </p>
        </div>
      </header>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#B9D9C8] bg-[#E8F0EA] px-4 py-3 text-sm font-semibold text-[#103B39]"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer text-xs font-bold underline"
          >
            Đóng
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left column: Tour selector */}
        <section
          aria-label="Danh sách tour cần đối chiếu giá"
          className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-2xs xl:col-span-5"
        >
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Tìm theo tên tour, điểm đến, nhà tổ chức…"
                aria-label="Tìm tour cần đối chiếu giá"
                className="w-full rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3.5 py-2 text-sm text-[#1C2928] focus:border-[#174B4A] focus:bg-white focus:outline-hidden"
              />
              <button
                type="submit"
                className="shrink-0 cursor-pointer rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
              >
                Tìm
              </button>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#384945]">
              <input
                type="checkbox"
                checked={onlyMissing}
                onChange={(event) => {
                  setOnlyMissing(event.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 accent-[#174B4A]"
              />
              <span>Chỉ hiển thị tour chưa có nguồn giá đối chiếu</span>
            </label>
          </form>

          {listError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {listError}
            </div>
          )}

          {listLoading ? (
            <div className="space-y-2.5" role="status">
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : listData && listData.items.length > 0 ? (
            <div className="space-y-2">
              {listData.items.map((tour: AdminTourMarketPriceListItemDto) => {
                const selected = tour.tourId === selectedTourId;
                const badge = positionBadge(tour.summary.position);
                return (
                  <button
                    key={tour.tourId}
                    type="button"
                    onClick={() => {
                      setSelectedTourId(tour.tourId);
                      setFormOpen(false);
                      setMutationError(null);
                    }}
                    className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-[#174B4A] bg-[#E8F0EA]/60 ring-1 ring-[#174B4A]'
                        : 'border-[#ECEEEB] bg-white hover:border-[#C2D6CC] hover:bg-[#FBF9F4]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-bold text-[#1C2928]">{tour.title}</p>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#5B6E69]">
                      {tour.operatorName} · {tour.durationDays} ngày
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#174B4A]">{formatVndPrice(tour.basePrice)}</span>
                      <span className="font-semibold text-[#5B6E69]">
                        {tour.activeReferenceCount}/{tour.totalReferenceCount} nguồn đang bật
                      </span>
                    </div>
                  </button>
                );
              })}

              {listData.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-[#5B6E69]">
                  <span>
                    Trang {listData.page} / {listData.totalPages} ({listData.totalCount} tour)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={listData.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="cursor-pointer rounded-lg border border-[#DCE2DD] px-2.5 py-1 font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={listData.page >= listData.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="cursor-pointer rounded-lg border border-[#DCE2DD] px-2.5 py-1 font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#DCE2DD] p-6 text-center text-xs text-[#5B6E69]">
              Không tìm thấy tour nào phù hợp bộ lọc hiện tại.
            </div>
          )}
        </section>

        {/* Right column: References management */}
        <section
          aria-label="Chi tiết nguồn giá đối chiếu của tour đang chọn"
          className="space-y-5 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs xl:col-span-7"
        >
          {detailLoading ? (
            <div role="status" className="space-y-3 py-6">
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : detailError ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {detailError}
            </div>
          ) : !detail ? (
            <div className="py-12 text-center text-sm text-[#5B6E69]">
              Chọn một tour ở danh sách bên trái để xem hoặc cập nhật giá đối chiếu từ các nơi bán khác.
            </div>
          ) : (
            <>
              {/* Tour header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECEEEB] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black text-[#1C2928]">{detail.title}</h2>
                    <Link
                      href={`/tours/${encodeURIComponent(detail.tourId)}#section-price-comparison`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] px-2 py-0.5 text-[11px] font-bold text-[#174B4A] hover:bg-[#E8F0EA]"
                    >
                      <span>Xem trang khách</span>
                      <span className="material-symbols-outlined text-xs" aria-hidden="true">
                        open_in_new
                      </span>
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-[#5B6E69]">
                    {detail.operatorName} · {detail.durationDays} ngày · Giá TripMate:{' '}
                    <strong className="text-[#174B4A]">{formatVndPrice(detail.basePrice)}</strong> (
                    {formatVndPrice(detail.tripMatePricePerDay)} / ngày)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    add
                  </span>
                  <span>Thêm nguồn giá</span>
                </button>
              </div>

              {/* Quick search links for Staff verification */}
              <div className="rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-3.5">
                <p className="text-xs font-bold text-[#1C2928]">
                  Tra cứu nhanh giá ngoài để kiểm chứng cho tour này:
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {detail.quickSearchLinks.map((link) => (
                    <a
                      key={link.sourceName}
                      href={link.searchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#C2D6CC] bg-white px-2.5 py-1 text-xs font-bold text-[#174B4A] hover:bg-[#E8F0EA]"
                    >
                      <span>{link.sourceName}</span>
                      <span className="material-symbols-outlined text-xs" aria-hidden="true">
                        open_in_new
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              {/* Active comparison summary */}
              {headline && (
                <div className="rounded-xl border border-[#DCE2DD] bg-[#E8F0EA]/40 p-4">
                  <p className="text-sm font-bold text-[#103B39]">{headline.headline}</p>
                  <p className="mt-0.5 text-xs text-[#384945]">{headline.detail}</p>
                </div>
              )}

              {/* Create / Edit form */}
              {formOpen && (
                <form
                  onSubmit={handleFormSubmit}
                  aria-label={form.referenceId ? 'Chỉnh sửa nguồn giá đối chiếu' : 'Thêm nguồn giá đối chiếu mới'}
                  className="space-y-4 rounded-2xl border-2 border-[#174B4A]/30 bg-[#FBF9F4] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-[#1C2928]">
                      {form.referenceId ? 'Chỉnh sửa nguồn giá đối chiếu' : 'Thêm nguồn giá đối chiếu mới'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setFormOpen(false)}
                      className="cursor-pointer text-xs font-bold text-[#5B6E69] hover:text-[#1C2928]"
                    >
                      Hủy
                    </button>
                  </div>

                  {formError && (
                    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {formError}
                    </div>
                  )}

                  <div className="space-y-2">
                    <label htmlFor="mp-source" className="block text-xs font-bold text-[#1C2928]">
                      Nền tảng / Đơn vị bán tour *
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_SOURCES.map((source) => (
                        <button
                          key={source}
                          type="button"
                          onClick={() => setForm((current) => ({ ...current, sourceName: source }))}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            form.sourceName === source
                              ? 'border-[#174B4A] bg-[#174B4A] text-white'
                              : 'border-[#DCE2DD] bg-white text-[#384945] hover:border-[#174B4A]'
                          }`}
                        >
                          {source}
                        </button>
                      ))}
                    </div>
                    <input
                      id="mp-source"
                      type="text"
                      required
                      maxLength={80}
                      value={form.sourceName}
                      onChange={(event) => setForm((current) => ({ ...current, sourceName: event.target.value }))}
                      className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="mp-title" className="mb-1 block text-xs font-bold text-[#1C2928]">
                      Tên gói tour trên nơi bán khác *
                    </label>
                    <input
                      id="mp-title"
                      type="text"
                      required
                      maxLength={250}
                      value={form.externalTourTitle}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, externalTourTitle: event.target.value }))
                      }
                      placeholder="VD: Tour Bà Nà Hills & Cầu Vàng 1 ngày kèm buffet trưa"
                      className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="mp-url" className="mb-1 block text-xs font-bold text-[#1C2928]">
                      Link trang nguồn kiểm chứng (https://...) *
                    </label>
                    <input
                      id="mp-url"
                      type="url"
                      required
                      maxLength={1000}
                      value={form.externalUrl}
                      onChange={(event) => setForm((current) => ({ ...current, externalUrl: event.target.value }))}
                      placeholder="https://www.klook.com/vi/..."
                      className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="mp-price" className="mb-1 block text-xs font-bold text-[#1C2928]">
                        Giá tham chiếu (VNĐ) *
                      </label>
                      <input
                        id="mp-price"
                        type="number"
                        min={1000}
                        step={1000}
                        required
                        value={form.priceVnd}
                        onChange={(event) => setForm((current) => ({ ...current, priceVnd: event.target.value }))}
                        placeholder="1420000"
                        className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="mp-days" className="mb-1 block text-xs font-bold text-[#1C2928]">
                        Số ngày *
                      </label>
                      <input
                        id="mp-days"
                        type="number"
                        min={1}
                        max={60}
                        required
                        value={form.durationDays}
                        onChange={(event) => setForm((current) => ({ ...current, durationDays: event.target.value }))}
                        className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="mp-date" className="mb-1 block text-xs font-bold text-[#1C2928]">
                        Ngày ghi nhận giá
                      </label>
                      <input
                        id="mp-date"
                        type="date"
                        value={form.observedDate}
                        onChange={(event) => setForm((current) => ({ ...current, observedDate: event.target.value }))}
                        className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="mp-inclusions" className="mb-1 block text-xs font-bold text-[#1C2928]">
                      Dịch vụ bao gồm (để khách so sánh công bằng)
                    </label>
                    <input
                      id="mp-inclusions"
                      type="text"
                      maxLength={500}
                      value={form.inclusionsSummary}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, inclusionsSummary: event.target.value }))
                      }
                      placeholder="Xe đưa đón, vé cáp treo, buffet trưa, HDV"
                      className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="mp-notes" className="mb-1 block text-xs font-bold text-[#1C2928]">
                      Ghi chú thêm (phụ thu, điều kiện, khác biệt)
                    </label>
                    <textarea
                      id="mp-notes"
                      rows={2}
                      maxLength={500}
                      value={form.notes}
                      onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                      placeholder="VD: Gói ghép đoàn đón trung tâm Đà Nẵng, chưa gồm vé Hầm rượu."
                      className="w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1C2928]">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))}
                      className="h-4 w-4 accent-[#174B4A]"
                    />
                    <span>Hiển thị công khai cho du khách</span>
                  </label>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setFormOpen(false)}
                      className="cursor-pointer rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#4A5D58]"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="cursor-pointer rounded-xl bg-[#174B4A] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#103B39] disabled:opacity-50"
                    >
                      {saving ? 'Đang lưu…' : form.referenceId ? 'Lưu thay đổi' : 'Thêm nguồn giá'}
                    </button>
                  </div>
                </form>
              )}

              {/* Saved references list */}
              {detail.references.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DCE2DD] p-8 text-center">
                  <p className="text-sm font-bold text-[#1C2928]">Tour này chưa có nguồn giá đối chiếu nào.</p>
                  <p className="mt-1 text-xs text-[#5B6E69]">
                    Bấm &ldquo;Thêm nguồn giá&rdquo; để nhập giá tham khảo từ Klook, Traveloka, iVIVU hoặc các hãng lữ
                    hành khác.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {detail.references.map((ref) => {
                    const delta = describeReferenceDelta(ref.priceDiffVnd, ref.priceDiffPercent);
                    return (
                      <div
                        key={ref.referenceId}
                        className={`rounded-2xl border p-4 ${
                          ref.isActive
                            ? 'border-[#DCE2DD] bg-white'
                            : 'border-dashed border-slate-300 bg-slate-50/70 opacity-75'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-black text-[#1C2928]">{ref.sourceName}</span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                  ref.isActive ? 'bg-[#E8F0EA] text-[#103B39]' : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {ref.isActive ? 'Đang hiển thị' : 'Đang ẩn'}
                              </span>
                              <span className="text-[11px] text-[#5B6E69]">
                                Ghi nhận {formatObservedDate(ref.observedAtUtc)}
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-semibold text-[#1C2928]">{ref.externalTourTitle}</p>
                            {ref.inclusionsSummary && (
                              <p className="mt-1 text-xs text-[#5B6E69]">Bao gồm: {ref.inclusionsSummary}</p>
                            )}
                            {ref.notes && <p className="mt-0.5 text-xs italic text-[#5B6E69]">{ref.notes}</p>}
                          </div>

                          <div className="text-right">
                            <p className="text-base font-black text-[#1C2928]">{formatVndPrice(ref.priceVnd)}</p>
                            <p className="text-[11px] text-[#5B6E69]">
                              {formatVndPrice(ref.pricePerDay)} / ngày · {ref.durationDays} ngày
                            </p>
                            <p className="mt-1 text-[11px] font-bold text-[#174B4A]">{delta.label}</p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEEEB] pt-3">
                          {isSafeExternalHttpUrl(ref.externalUrl) ? (
                            <a
                              href={ref.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#174B4A] hover:underline"
                            >
                              <span>Mở link nguồn</span>
                              <span className="material-symbols-outlined text-xs" aria-hidden="true">
                                open_in_new
                              </span>
                            </a>
                          ) : (
                            <span />
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(ref)}
                              className="cursor-pointer rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1 text-xs font-bold text-[#384945] hover:bg-[#FBF9F4]"
                            >
                              {ref.isActive ? 'Ẩn' : 'Bật lại'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(ref)}
                              className="cursor-pointer rounded-lg border border-[#C2D6CC] bg-[#E8F0EA]/60 px-2.5 py-1 text-xs font-bold text-[#103B39] hover:bg-[#E8F0EA]"
                            >
                              Chỉnh sửa
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === ref.referenceId}
                              onClick={() => handleDelete(ref)}
                              className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              {deletingId === ref.referenceId ? 'Đang xóa…' : 'Xóa'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

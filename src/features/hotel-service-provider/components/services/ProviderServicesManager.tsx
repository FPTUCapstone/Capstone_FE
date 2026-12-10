'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useProviderLocale } from '../common/ProviderLocaleContext';
import { HotelRoomsManager } from './HotelRoomsManager';
import { PaymentPolicyPanel } from './PaymentPolicyPanel';
import { ROUTES } from '@/lib/routes';

export interface ProviderLinkedPoi {
  poiId: number;
  name: string;
  address: string | null;
  category: string;
  primaryImageUrl: string | null;
}

export interface ProviderWorkspaceProfile {
  providerId: number;
  businessName: string;
  category: 'Hotel' | 'Vehicle' | 'Restaurant' | string;
  contactEmail: string | null;
  contactPhone: string | null;
  linkedPois: ProviderLinkedPoi[];
}

export interface ProviderManagedService {
  id: number;
  poiId: number | null;
  poiName: string | null;
  name: string;
  category: string;
  description: string | null;
  priceAmount: number;
  currencyCode: string;
  priceUnit: string;
  priceIncludesTax: boolean;
  refundableDepositAmount: number | null;
  capacity: number | null;
  availabilityStatus: 'Available' | 'Unavailable' | string;
  coverImageUrl: string | null;
  fulfilmentLocationLabel: string | null;
  pickupOrArrivalInstructions: string | null;
  cancellationPolicySummary: string | null;
  attributes: Record<string, unknown>;
  futureOpenSlotCount: number;
  lastUpdatedAtUtc: string;
}

interface ServiceFormState {
  poiId: string;
  name: string;
  description: string;
  priceAmount: string;
  priceUnit: string;
  capacity: string;
  availabilityStatus: 'Available' | 'Unavailable';
  priceIncludesTax: boolean;
  refundableDepositAmount: string;
  coverImageUrl: string;
  fulfilmentLocationLabel: string;
  pickupOrArrivalInstructions: string;
  cancellationPolicySummary: string;
  // Vehicle attributes
  transmission: string;
  seats: string;
  luggageCapacity: string;
  licenseRequired: boolean;
  // Restaurant attributes
  cuisine: string;
  servingSize: string;
  reservationType: string;
}

const INPUT_CLASS =
  'mt-1 block w-full rounded-xl border border-[#D5DDD8] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 disabled:bg-[#F5F7F6] disabled:cursor-not-allowed';
const BTN_PRIMARY =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A] disabled:cursor-not-allowed disabled:opacity-50';

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function priceUnitLabel(unit: string, isVi: boolean): string {
  const map: Record<string, [string, string]> = {
    PerDay: ['/ ngày', '/ day'],
    PerNight: ['/ đêm', '/ night'],
    PerItem: ['/ lượt', '/ unit'],
    PerPerson: ['/ người', '/ guest'],
  };
  const pair = map[unit];
  return pair ? (isVi ? pair[0] : pair[1]) : unit;
}

function defaultFormState(category: string, firstPoiId?: number): ServiceFormState {
  return {
    poiId: firstPoiId ? String(firstPoiId) : '',
    name: '',
    description: '',
    priceAmount: '',
    priceUnit: category === 'Restaurant' ? 'PerPerson' : 'PerDay',
    capacity: '5',
    availabilityStatus: 'Available',
    priceIncludesTax: false,
    refundableDepositAmount: '',
    coverImageUrl: '',
    fulfilmentLocationLabel: '',
    pickupOrArrivalInstructions: '',
    cancellationPolicySummary: '',
    transmission: '',
    seats: '',
    luggageCapacity: '',
    licenseRequired: false,
    cuisine: '',
    servingSize: '',
    reservationType: '',
  };
}

function serviceToFormState(service: ProviderManagedService, fallbackPoiId?: number): ServiceFormState {
  const attrs = service.attributes ?? {};
  return {
    poiId: service.poiId ? String(service.poiId) : fallbackPoiId ? String(fallbackPoiId) : '',
    name: service.name,
    description: service.description ?? '',
    priceAmount: String(service.priceAmount),
    priceUnit: service.priceUnit,
    capacity: service.capacity != null ? String(service.capacity) : '',
    availabilityStatus: service.availabilityStatus === 'Unavailable' ? 'Unavailable' : 'Available',
    priceIncludesTax: service.priceIncludesTax,
    refundableDepositAmount:
      service.refundableDepositAmount != null ? String(service.refundableDepositAmount) : '',
    coverImageUrl: service.coverImageUrl ?? '',
    fulfilmentLocationLabel: service.fulfilmentLocationLabel ?? '',
    pickupOrArrivalInstructions: service.pickupOrArrivalInstructions ?? '',
    cancellationPolicySummary: service.cancellationPolicySummary ?? '',
    transmission: typeof attrs.transmission === 'string' ? attrs.transmission : '',
    seats: attrs.seats != null ? String(attrs.seats) : '',
    luggageCapacity: typeof attrs.luggageCapacity === 'string' ? attrs.luggageCapacity : '',
    licenseRequired: attrs.licenseRequired === true,
    cuisine: typeof attrs.cuisine === 'string' ? attrs.cuisine : '',
    servingSize: typeof attrs.servingSize === 'string' ? attrs.servingSize : '',
    reservationType: typeof attrs.reservationType === 'string' ? attrs.reservationType : '',
  };
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => null);
  if (body && typeof body === 'object' && typeof body.title === 'string' && body.title.trim()) {
    return body.title.trim();
  }
  return fallback;
}

export function ProviderServicesManager() {
  const { locale } = useProviderLocale('vi');
  const isVi = locale === 'vi';

  const [profile, setProfile] = useState<ProviderWorkspaceProfile | null>(null);
  const [services, setServices] = useState<ProviderManagedService[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ServiceFormState>(() => defaultFormState('Vehicle'));
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState<{ text: string; serviceId: number } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch('/api/provider/profile', { cache: 'no-store', signal: controller.signal }),
      fetch('/api/provider/commercial-services/manage', { cache: 'no-store', signal: controller.signal }),
    ])
      .then(async ([profileRes, servicesRes]) => {
        if (!profileRes.ok) {
          throw new Error(
            await readErrorMessage(profileRes, 'Không thể tải hồ sơ đối tác.')
          );
        }
        const profileData = (await profileRes.json()) as ProviderWorkspaceProfile;
        const servicesData = servicesRes.ok
          ? ((await servicesRes.json()) as ProviderManagedService[])
          : [];
        if (controller.signal.aborted) return;
        setProfile(profileData);
        setServices(servicesData);
        setForm(defaultFormState(profileData.category, profileData.linkedPois[0]?.poiId));
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) {
          setLoadError(err.message || 'Không thể tải dữ liệu.');
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const category = profile?.category ?? 'Vehicle';
  const isHotel = category === 'Hotel';
  const isVehicle = category === 'Vehicle';
  const isRestaurant = category === 'Restaurant';

  const activeImagePreview = previewUrl || form.coverImageUrl || null;

  const priceUnits = useMemo(
    () =>
      isRestaurant
        ? [
            { value: 'PerPerson', label: isVi ? 'Mỗi khách (VND / người)' : 'Per guest (VND / person)' },
            { value: 'PerItem', label: isVi ? 'Mỗi bàn / suất (VND / lượt)' : 'Per table / set (VND / unit)' },
          ]
        : [
            { value: 'PerDay', label: isVi ? 'Mỗi ngày (VND / ngày)' : 'Per day (VND / day)' },
            { value: 'PerItem', label: isVi ? 'Mỗi lượt thuê (VND / lượt)' : 'Per rental (VND / unit)' },
          ],
    [isRestaurant, isVi]
  );

  function startCreate() {
    setEditingId(null);
    setForm(defaultFormState(category, profile?.linkedPois[0]?.poiId));
    clearPendingFile();
    setFormError('');
    setSavedNotice(null);
  }

  function startEdit(service: ProviderManagedService) {
    setEditingId(service.id);
    setForm(serviceToFormState(service, profile?.linkedPois[0]?.poiId));
    clearPendingFile();
    setFormError('');
    setSavedNotice(null);
  }

  function clearPendingFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPendingFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function clearCoverImage() {
    clearPendingFile();
    setForm((prev) => ({ ...prev, coverImageUrl: '' }));
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormError(isVi ? 'Ảnh vượt quá 5 MB. Vui lòng chọn ảnh nhỏ hơn.' : 'Image exceeds 5 MB.');
      event.target.value = '';
      return;
    }
    setFormError('');

    // If editing an existing service, upload immediately so the provider gets instant Cloudinary URL feedback.
    if (editingId !== null) {
      setUploadingPhoto(true);
      try {
        const uploaded = await uploadCoverImage(editingId, file);
        setServices((prev) => prev.map((item) => (item.id === uploaded.id ? uploaded : item)));
        setForm((prev) => ({ ...prev, coverImageUrl: uploaded.coverImageUrl ?? '' }));
        setSavedNotice({
          serviceId: uploaded.id,
          text: isVi ? 'Đã tải và cập nhật ảnh bìa dịch vụ.' : 'Cover photo uploaded and saved.',
        });
      } catch (err) {
        setFormError(
          err instanceof Error
            ? err.message
            : isVi
            ? 'Không thể tải ảnh lên.'
            : 'Unable to upload image.'
        );
      } finally {
        setUploadingPhoto(false);
        event.target.value = '';
      }
      return;
    }

    // Creating a new service: stage file for upload right after service creation.
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setForm((prev) => ({ ...prev, coverImageUrl: '' }));
  }

  async function uploadCoverImage(serviceId: number, file: File): Promise<ProviderManagedService> {
    const body = new FormData();
    body.append('file', file, file.name);
    const response = await fetch(`/api/provider/commercial-services/${serviceId}/cover-image`, {
      method: 'POST',
      body,
    });
    if (!response.ok) {
      throw new Error(
        await readErrorMessage(
          response,
          isVi ? 'Không thể tải ảnh bìa lên. Vui lòng thử lại.' : 'Failed to upload cover photo.'
        )
      );
    }
    return (await response.json()) as ProviderManagedService;
  }

  function buildPayload() {
    const attributes: Record<string, unknown> = {};
    if (isVehicle) {
      if (form.transmission.trim()) attributes.transmission = form.transmission.trim();
      const seatsNum = Number.parseInt(form.seats, 10);
      if (Number.isFinite(seatsNum) && seatsNum > 0) attributes.seats = seatsNum;
      if (form.luggageCapacity.trim()) attributes.luggageCapacity = form.luggageCapacity.trim();
      attributes.licenseRequired = form.licenseRequired;
    } else if (isRestaurant) {
      if (form.cuisine.trim()) attributes.cuisine = form.cuisine.trim();
      if (form.servingSize.trim()) attributes.servingSize = form.servingSize.trim();
      if (form.reservationType.trim()) attributes.reservationType = form.reservationType.trim();
    }

    const price = Number(form.priceAmount);
    const capacity = form.capacity.trim() ? Number.parseInt(form.capacity, 10) : null;
    const deposit = form.refundableDepositAmount.trim()
      ? Number(form.refundableDepositAmount)
      : null;

    return {
      poiId: Number(form.poiId),
      name: form.name.trim(),
      description: form.description.trim() || null,
      priceAmount: Number.isFinite(price) ? price : -1,
      priceUnit: form.priceUnit,
      capacity: capacity !== null && Number.isFinite(capacity) ? capacity : null,
      availabilityStatus: form.availabilityStatus,
      priceIncludesTax: form.priceIncludesTax,
      refundableDepositAmount: deposit !== null && Number.isFinite(deposit) ? deposit : null,
      coverImageUrl: form.coverImageUrl.trim() || null,
      fulfilmentLocationLabel: form.fulfilmentLocationLabel.trim() || null,
      pickupOrArrivalInstructions: form.pickupOrArrivalInstructions.trim() || null,
      cancellationPolicySummary: form.cancellationPolicySummary.trim() || null,
      attributes: Object.keys(attributes).length > 0 ? attributes : null,
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    setSavedNotice(null);

    if (!form.poiId) {
      setFormError(
        isVi ? 'Vui lòng chọn địa điểm thương mại liên kết.' : 'Please select a linked location.'
      );
      return;
    }
    if (!form.name.trim()) {
      setFormError(isVi ? 'Vui lòng nhập tên dịch vụ.' : 'Please enter a service name.');
      return;
    }
    const price = Number(form.priceAmount);
    if (form.priceAmount.trim() === '' || !Number.isFinite(price) || price < 0 || price > 999999999) {
      setFormError(isVi ? 'Vui lòng nhập mức giá hợp lệ (0 – 999.999.999 VND).' : 'Please enter a valid price.');
      return;
    }
    if (form.capacity.trim() !== '') {
      const cap = Number(form.capacity);
      if (!Number.isInteger(cap) || cap < 1 || cap > 10000) {
        setFormError(
          isVi ? 'Sức chứa tối đa phải là số nguyên từ 1 đến 10.000.' : 'Capacity must be an integer between 1 and 10,000.'
        );
        return;
      }
    }
    if (form.refundableDepositAmount.trim() !== '') {
      const dep = Number(form.refundableDepositAmount);
      if (!Number.isFinite(dep) || dep < 0 || dep > 999999999) {
        setFormError(isVi ? 'Tiền cọc hoàn lại không hợp lệ.' : 'Refundable deposit amount is invalid.');
        return;
      }
    }
    if (form.coverImageUrl.trim() && !/^https:\/\/\S+$/i.test(form.coverImageUrl.trim())) {
      setFormError(
        isVi
          ? 'Link ảnh bìa phải bắt đầu bằng https:// hoặc dùng nút tải ảnh từ máy.'
          : 'Cover image URL must start with https://.'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload();
      const isEdit = editingId !== null;
      const response = await fetch(
        isEdit
          ? `/api/provider/commercial-services/${editingId}`
          : '/api/provider/commercial-services',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        throw new Error(
          await readErrorMessage(
            response,
            isVi ? 'Không thể lưu dịch vụ. Vui lòng kiểm tra lại thông tin.' : 'Unable to save service.'
          )
        );
      }

      let saved = (await response.json()) as ProviderManagedService;

      if (!isEdit && pendingFile) {
        try {
          saved = await uploadCoverImage(saved.id, pendingFile);
        } catch (photoErr) {
          setServices((prev) => [saved, ...prev]);
          setEditingId(saved.id);
          setForm(serviceToFormState(saved, profile?.linkedPois[0]?.poiId));
          clearPendingFile();
          setFormError(
            isVi
              ? `Đã tạo dịch vụ "${saved.name}" nhưng chưa tải được ảnh bìa: ${
                  photoErr instanceof Error ? photoErr.message : 'Lỗi tải ảnh'
                }. Bạn có thể tải ảnh lại ngay bên dưới.`
              : `Service created, but cover upload failed: ${
                  photoErr instanceof Error ? photoErr.message : 'Upload error'
                }`
          );
          return;
        }
      }

      if (isEdit) {
        setServices((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      } else {
        setServices((prev) => [saved, ...prev]);
      }
      setEditingId(saved.id);
      setForm(serviceToFormState(saved, profile?.linkedPois[0]?.poiId));
      clearPendingFile();
      setSavedNotice({
        serviceId: saved.id,
        text: isEdit
          ? isVi
            ? `Đã cập nhật dịch vụ "${saved.name}". Thay đổi đã hiển thị cho du khách.`
            : `Updated "${saved.name}". Changes are live.`
          : isVi
          ? `Đã tạo dịch vụ "${saved.name}"! Tiếp theo hãy mở khung giờ phục vụ để du khách có thể gửi yêu cầu đặt.`
          : `Created "${saved.name}"! Next, publish availability slots so travelers can request bookings.`,
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isVi
          ? 'Không thể lưu dịch vụ.'
          : 'Unable to save service.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#DCE2DD] bg-white p-14 text-center text-xs text-[#5B6E69] shadow-xs"
      >
        <span className="material-symbols-outlined mx-auto mb-2 block animate-spin text-[28px] text-[#174B4A]">
          progress_activity
        </span>
        {isVi ? 'Đang tải danh mục dịch vụ của bạn…' : 'Loading your services…'}
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex items-center gap-2.5 rounded-2xl border border-[#FECDD3] bg-[#FDECEF] px-5 py-4 text-sm font-semibold text-[#991B1B]"
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          error
        </span>
        <span>{loadError}</span>
      </div>
    );
  }

  if (isHotel) {
    return (
      <section className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1C2928]">
            {isVi ? 'Phòng của tôi' : 'My Rooms'}
          </h1>
          <p className="mt-1 text-[13px] text-[#5B6E69]">
            {profile?.businessName}
          </p>
        </div>
        <div className="rounded-2xl border border-[#C2D6CC] bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F0EA] text-[#174B4A]">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                hotel
              </span>
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#1C2928]">
                {isVi
                  ? 'Tài khoản Lưu trú quản lý ảnh & thông tin tại mục Lưu trú'
                  : 'Accommodation accounts manage photos & details in Stays'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                {isVi
                  ? 'Bạn có thể tải ảnh đại diện cơ sở, cập nhật mô tả giới thiệu, bật công bố và mở nhận yêu cầu lưu trú trực tiếp từ du khách tại trang Quản lý lưu trú.'
                  : 'Upload property photos, update descriptions, publish your listing, and open guest stay requests from the Stays management workspace.'}
              </p>
            </div>
          </div>
          <div>
            <Link href={ROUTES.provider.stays} className={BTN_PRIMARY}>
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                hotel
              </span>
              {isVi ? 'Mở quản lý lưu trú & tải ảnh' : 'Open Stays & Photos'}
            </Link>
          </div>
        </div>

        {/* TM-231: rooms are the services a traveler is quoted and books; photos stay with the stay listing. */}
        <HotelRoomsManager
          pois={profile?.linkedPois ?? []}
          initialRooms={services}
          isVi={isVi}
        />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-[#C2D6CC] bg-[#E8F0EA] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#174B4A]">
              {isVehicle
                ? isVi ? 'Thuê phương tiện' : 'Vehicle Rental'
                : isVi ? 'Nhà hàng' : 'Restaurant'}
            </span>
            {profile?.businessName && (
              <span className="text-xs font-semibold text-[#5B6E69]">{profile.businessName}</span>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#1C2928]">
            {isVi ? 'Quản lý dịch vụ & Ảnh hiển thị' : 'Manage Services & Photos'}
          </h1>
          <p className="mt-1 text-[13px] text-[#5B6E69]">
            {isVi
              ? 'Tạo mới hoặc chỉnh sửa thông tin dịch vụ, giá, ảnh bìa và trạng thái mở hiển thị cho du khách gửi yêu cầu đặt.'
              : 'Create or edit your services, pricing, cover photos, and visibility so travelers can submit booking requests.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={startCreate} className={BTN_PRIMARY}>
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              add
            </span>
            {isVi ? 'Thêm dịch vụ mới' : 'New Service'}
          </button>
          <Link href={ROUTES.provider.availability} className={BTN_SECONDARY}>
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              calendar_month
            </span>
            {isVi ? 'Mở lịch dịch vụ' : 'Service Availability'}
          </Link>
        </div>
      </div>

      {/* 3-Step End-to-End Booking Flow Guide */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#DCE2DD] bg-white p-4 sm:grid-cols-3">
        <div className="flex items-start gap-3 rounded-xl bg-[#EDF5F1] p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#174B4A] text-xs font-extrabold text-white">
            1
          </span>
          <div className="text-xs">
            <p className="font-bold text-[#1C2928]">
              {isVi ? 'Tạo nội dung & ảnh dịch vụ' : 'Create service & photo'}
            </p>
            <p className="mt-0.5 text-[#5B6E69]">
              {isVi
                ? 'Nhập tên, mô tả, giá, sức chứa và tải ảnh bìa. Lưu là hiện ngay trên trang Dịch vụ.'
                : 'Add title, description, price, capacity & photo. Published immediately.'}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl bg-[#F7F5EF] p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B96D4C] text-xs font-extrabold text-white">
            2
          </span>
          <div className="text-xs">
            <p className="font-bold text-[#1C2928]">
              {isVi ? 'Công bố khung giờ trống' : 'Publish open time slots'}
            </p>
            <p className="mt-0.5 text-[#5B6E69]">
              {isVi
                ? 'Mở ngày giờ và số lượng suất ở mục Lịch dịch vụ để du khách chọn khi gửi yêu cầu.'
                : 'Open dates and capacity in Service Availability so travelers can select a slot.'}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-xl bg-[#F7F5EF] p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#3D524E] text-xs font-extrabold text-white">
            3
          </span>
          <div className="text-xs">
            <p className="font-bold text-[#1C2928]">
              {isVi ? 'Nhận & xác nhận yêu cầu' : 'Confirm booking requests'}
            </p>
            <p className="mt-0.5 text-[#5B6E69]">
              {isVi
                ? 'Xác nhận hoặc từ chối yêu cầu đặt của du khách tại mục Yêu cầu đặt dịch vụ.'
                : 'Confirm or decline traveler requests in Booking Requests.'}
            </p>
          </div>
        </div>
      </div>

      {/* Saved / Success Banner */}
      {savedNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#A7F3D0] bg-[#E6F7F0] px-4 py-3 text-xs font-semibold text-[#065F46]"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              check_circle
            </span>
            <span>{savedNotice.text}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${ROUTES.provider.availability}?serviceId=${savedNotice.serviceId}`}
              className="inline-flex items-center gap-1 rounded-lg bg-[#174B4A] px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-[#103B39]"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                calendar_add_on
              </span>
              {isVi ? 'Mở lịch phục vụ ngay' : 'Publish slots now'}
            </Link>
            <Link
              href={ROUTES.service(savedNotice.serviceId)}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg border border-[#065F46]/30 bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#065F46] hover:bg-[#F4FAF7]"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                open_in_new
              </span>
              {isVi ? 'Xem trang khách đặt' : 'Preview public page'}
            </Link>
          </div>
        </div>
      )}

      {/* Main 2-Column Layout: Service List (5 cols) + Editor Form (7 cols) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left Column: Existing Services */}
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-[#1C2928]">
              {isVi ? `Danh sách dịch vụ (${services.length})` : `Your Services (${services.length})`}
            </h2>
            {editingId !== null && (
              <button
                type="button"
                onClick={startCreate}
                className="text-xs font-bold text-[#174B4A] hover:underline cursor-pointer"
              >
                + {isVi ? 'Tạo mới' : 'Create new'}
              </button>
            )}
          </div>

          {services.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#BFC9C3] bg-white p-8 text-center">
              <span className="material-symbols-outlined mx-auto block text-[36px] text-[#8E9E9B]">
                storefront
              </span>
              <h3 className="mt-2 text-sm font-bold text-[#1C2928]">
                {isVi ? 'Chưa có dịch vụ nào' : 'No services created yet'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                {isVi
                  ? 'Hãy điền biểu mẫu bên cạnh để tạo dịch vụ đầu tiên kèm ảnh bìa, giá và mô tả. Sau khi lưu, bạn chỉ cần mở khung giờ là du khách có thể gửi yêu cầu đặt ngay.'
                  : 'Fill out the form on the right to publish your first service with photos and pricing.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {services.map((service) => {
                const isSelected = editingId === service.id;
                const isAvailable = service.availabilityStatus === 'Available';
                return (
                  <article
                    key={service.id}
                    className={`overflow-hidden rounded-2xl border bg-white transition ${
                      isSelected
                        ? 'border-[#174B4A] ring-2 ring-[#174B4A]/15 shadow-sm'
                        : 'border-[#DCE2DD] hover:border-[#B8C4BE]'
                    }`}
                  >
                    <div className="flex gap-3.5 p-3.5">
                      {/* Thumbnail */}
                      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#E8ECE9] bg-[#F2F5F3]">
                        {service.coverImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={service.coverImageUrl}
                            alt={service.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center text-[#8E9E9B]">
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                              image
                            </span>
                            <span className="mt-0.5 text-[10px] font-semibold">
                              {isVi ? 'Chưa có ảnh' : 'No photo'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                              isAvailable
                                ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]'
                                : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]'
                            }`}
                          >
                            {isAvailable
                              ? isVi ? 'Đang hiển thị' : 'Visible'
                              : isVi ? 'Tạm ẩn' : 'Hidden'}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                              service.futureOpenSlotCount > 0
                                ? 'border-[#C2D6CC] bg-[#E8F0EA] text-[#174B4A]'
                                : 'border-[#FDE68A] bg-[#FEF3E2] text-[#92400E]'
                            }`}
                          >
                            {service.futureOpenSlotCount > 0
                              ? isVi
                                ? `${service.futureOpenSlotCount} khung giờ mở`
                                : `${service.futureOpenSlotCount} open slots`
                              : isVi
                              ? 'Chưa mở lịch'
                              : 'No slots yet'}
                          </span>
                        </div>

                        <h3 className="mt-1.5 truncate text-sm font-extrabold text-[#1C2928]">
                          {service.name}
                        </h3>
                        <p className="mt-0.5 text-xs font-bold text-[#174B4A]">
                          {formatVnd(service.priceAmount)}{' '}
                          <span className="font-medium text-[#5B6E69]">
                            {priceUnitLabel(service.priceUnit, isVi)}
                          </span>
                        </p>
                        {service.poiName && (
                          <p className="mt-0.5 truncate text-[11px] text-[#5B6E69]">
                            {service.poiName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF1ED] bg-[#FBF9F4] px-3.5 py-2">
                      <button
                        type="button"
                        onClick={() => startEdit(service)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#174B4A] hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          edit
                        </span>
                        {isSelected
                          ? isVi ? 'Đang chỉnh sửa' : 'Editing'
                          : isVi ? 'Chỉnh sửa' : 'Edit'}
                      </button>

                      <div className="flex items-center gap-3">
                        <Link
                          href={`${ROUTES.provider.availability}?serviceId=${service.id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#995436] hover:underline"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            calendar_month
                          </span>
                          {isVi ? 'Mở lịch' : 'Availability'}
                        </Link>
                        {isAvailable && (
                          <Link
                            href={ROUTES.service(service.id)}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B6E69] hover:text-[#1C2928]"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              open_in_new
                            </span>
                            {isVi ? 'Xem' : 'View'}
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Create / Edit Service Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border-2 border-[#C8D6CE] bg-white p-5 sm:p-6 shadow-xs space-y-5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1EE] pb-3.5">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#1C2928]">
              <span className="material-symbols-outlined text-[20px] text-[#174B4A]" aria-hidden="true">
                {editingId !== null ? 'edit_note' : 'add_business'}
              </span>
              <span>
                {editingId !== null
                  ? isVi ? `Chỉnh sửa dịch vụ #${editingId}` : `Edit Service #${editingId}`
                  : isVi ? 'Tạo dịch vụ mới' : 'Create New Service'}
              </span>
            </h2>
            {editingId !== null && (
              <button type="button" onClick={startCreate} className={BTN_SECONDARY}>
                {isVi ? 'Hủy sửa · Tạo mới' : 'Cancel · New'}
              </button>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                error
              </span>
              <span>{formError}</span>
            </div>
          )}

          {/* Cover Photo Upload & Preview */}
          <div className="space-y-2.5 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#1C2928]">
                  {isVi ? 'Ảnh bìa dịch vụ' : 'Service Cover Photo'}
                </p>
                <p className="text-[11px] text-[#5B6E69]">
                  {isVi
                    ? 'Hỗ trợ JPG, PNG, WebP (tối đa 5 MB). Ảnh hiển thị ngay trên trang tìm kiếm & đặt dịch vụ.'
                    : 'JPG, PNG, or WebP up to 5 MB. Displayed publicly on the Services catalog.'}
                </p>
              </div>
              <label
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#174B4A] bg-white px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#E8F0EA] ${
                  uploadingPhoto || saving ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  upload
                </span>
                <span>
                  {uploadingPhoto
                    ? isVi ? 'Đang tải ảnh…' : 'Uploading…'
                    : isVi ? 'Tải ảnh từ máy' : 'Upload photo'}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileSelect}
                  disabled={uploadingPhoto || saving}
                  className="sr-only"
                />
              </label>
            </div>

            {activeImagePreview ? (
              <div className="relative h-44 w-full overflow-hidden rounded-xl border border-[#DCE2DD] bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeImagePreview}
                  alt={form.name || 'Preview'}
                  className="h-full w-full object-cover"
                />
                {pendingFile && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-[#174B4A]/90 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                    {isVi ? 'Ảnh sẽ tự tải lên khi bấm Lưu' : 'Will upload on Save'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearCoverImage}
                  disabled={saving || uploadingPhoto}
                  className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-[#1C2928]/80 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#991B1B] cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    close
                  </span>
                  <span>{isVi ? 'Xóa ảnh' : 'Remove'}</span>
                </button>
              </div>
            ) : (
              <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-[#C2D6CC] bg-white text-xs text-[#61736F]">
                <span className="material-symbols-outlined text-[28px] text-[#8E9E9B]" aria-hidden="true">
                  add_photo_alternate
                </span>
                <span className="mt-1">
                  {isVi ? 'Chưa chọn ảnh bìa' : 'No cover photo selected'}
                </span>
              </div>
            )}

            <div>
              <label htmlFor="service-cover-url" className="block text-[11px] font-semibold text-[#5B6E69]">
                {isVi ? 'Hoặc dán đường dẫn ảnh HTTPS (tùy chọn)' : 'Or paste an HTTPS image URL (optional)'}
              </label>
              <input
                id="service-cover-url"
                type="url"
                value={form.coverImageUrl}
                onChange={(e) => {
                  if (pendingFile) clearPendingFile();
                  setForm((prev) => ({ ...prev, coverImageUrl: e.target.value }));
                }}
                placeholder="https://..."
                disabled={saving || uploadingPhoto}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Linked POI & Service Name */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="service-poi" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Địa điểm thương mại liên kết' : 'Linked Location (POI)'}{' '}
                <span className="text-[#E02D4D]">*</span>
              </label>
              <select
                id="service-poi"
                value={form.poiId}
                onChange={(e) => setForm((prev) => ({ ...prev, poiId: e.target.value }))}
                disabled={saving}
                required
                className={INPUT_CLASS}
              >
                {!profile?.linkedPois.length && (
                  <option value="">
                    {isVi ? 'Chưa có địa điểm liên kết' : 'No linked POI'}
                  </option>
                )}
                {profile?.linkedPois.map((poi) => (
                  <option key={poi.poiId} value={poi.poiId}>
                    {poi.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="service-status" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Trạng thái hiển thị' : 'Visibility Status'}
              </label>
              <select
                id="service-status"
                value={form.availabilityStatus}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    availabilityStatus:
                      e.target.value === 'Unavailable' ? 'Unavailable' : 'Available',
                  }))
                }
                disabled={saving}
                className={INPUT_CLASS}
              >
                <option value="Available">
                  {isVi ? 'Hiển thị ngay cho du khách (Available)' : 'Visible to travelers (Available)'}
                </option>
                <option value="Unavailable">
                  {isVi ? 'Tạm ẩn dịch vụ (Unavailable)' : 'Temporarily hidden (Unavailable)'}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="service-name" className="block text-xs font-bold text-[#1C2928]">
              {isVi ? 'Tên gói dịch vụ' : 'Service Name'}{' '}
              <span className="text-[#E02D4D]">*</span>
            </label>
            <input
              id="service-name"
              type="text"
              required
              maxLength={200}
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={
                isVehicle
                  ? isVi ? 'VD: Xe tay ga Honda AirBlade 160 đời mới' : 'e.g. Honda AirBlade 160 Scooter'
                  : isVi ? 'VD: Đặt bàn view sông cho nhóm 4 người' : 'e.g. Riverside Table for 4'
              }
              disabled={saving}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="service-description" className="block text-xs font-bold text-[#1C2928]">
              {isVi ? 'Mô tả nội dung dịch vụ' : 'Service Description'}
            </label>
            <textarea
              id="service-description"
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder={
                isVehicle
                  ? isVi
                    ? 'Mô tả dòng xe, phụ kiện đi kèm (mũ bảo hiểm, áo mưa), dịch vụ giao xe tận nơi...'
                    : 'Describe vehicle model, helmets included, delivery options...'
                  : isVi
                  ? 'Mô tả không gian, món ăn nổi bật, ưu đãi bàn đặt trước...'
                  : 'Describe dining space, signature dishes, reservation benefits...'
              }
              disabled={saving}
              className={INPUT_CLASS}
            />
          </div>

          {/* Pricing & Capacity */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="service-price" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Giá tham khảo (VND)' : 'Price (VND)'}{' '}
                <span className="text-[#E02D4D]">*</span>
              </label>
              <input
                id="service-price"
                type="number"
                min={0}
                max={999999999}
                step={1000}
                required
                value={form.priceAmount}
                onChange={(e) => setForm((prev) => ({ ...prev, priceAmount: e.target.value }))}
                placeholder="150000"
                disabled={saving}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="service-unit" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Đơn vị tính giá' : 'Price Unit'}
              </label>
              <select
                id="service-unit"
                value={form.priceUnit}
                onChange={(e) => setForm((prev) => ({ ...prev, priceUnit: e.target.value }))}
                disabled={saving}
                className={INPUT_CLASS}
              >
                {priceUnits.map((unit) => (
                  <option key={unit.value} value={unit.value}>
                    {unit.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="service-capacity" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Sức chứa tối đa / khung giờ' : 'Max Capacity / Slot'}
              </label>
              <input
                id="service-capacity"
                type="number"
                min={1}
                max={10000}
                value={form.capacity}
                onChange={(e) => setForm((prev) => ({ ...prev, capacity: e.target.value }))}
                placeholder="5"
                disabled={saving}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
            <div>
              <label htmlFor="service-deposit" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Tiền cọc hoàn lại (VND, tùy chọn)' : 'Refundable Deposit (VND, optional)'}
              </label>
              <input
                id="service-deposit"
                type="number"
                min={0}
                max={999999999}
                step={10000}
                value={form.refundableDepositAmount}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, refundableDepositAmount: e.target.value }))
                }
                placeholder="0"
                disabled={saving}
                className={INPUT_CLASS}
              />
            </div>

            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3.5 py-2 text-xs font-semibold text-[#1C2928]">
              <input
                type="checkbox"
                checked={form.priceIncludesTax}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, priceIncludesTax: e.target.checked }))
                }
                disabled={saving}
                className="h-4 w-4 accent-[#174B4A]"
              />
              <span>{isVi ? 'Giá đã bao gồm thuế & phí' : 'Price includes tax & fees'}</span>
            </label>
          </div>

          {/* Category-Specific Attributes */}
          {isVehicle && (
            <div className="space-y-3 rounded-xl border border-[#DCE2DD] bg-[#F7F8F6] p-4">
              <p className="text-xs font-extrabold text-[#1C2928]">
                {isVi ? 'Thông số phương tiện (tùy chọn)' : 'Vehicle Specifications (optional)'}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="attr-transmission" className="block text-[11px] font-bold text-[#5B6E69]">
                    {isVi ? 'Hộp số' : 'Transmission'}
                  </label>
                  <input
                    id="attr-transmission"
                    type="text"
                    value={form.transmission}
                    onChange={(e) => setForm((prev) => ({ ...prev, transmission: e.target.value }))}
                    placeholder={isVi ? 'VD: Tự động / Số sàn' : 'Automatic / Manual'}
                    disabled={saving}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="attr-seats" className="block text-[11px] font-bold text-[#5B6E69]">
                    {isVi ? 'Số chỗ ngồi' : 'Seats'}
                  </label>
                  <input
                    id="attr-seats"
                    type="number"
                    min={1}
                    max={60}
                    value={form.seats}
                    onChange={(e) => setForm((prev) => ({ ...prev, seats: e.target.value }))}
                    placeholder="2"
                    disabled={saving}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="attr-luggage" className="block text-[11px] font-bold text-[#5B6E69]">
                    {isVi ? 'Sức chứa hành lý' : 'Luggage'}
                  </label>
                  <input
                    id="attr-luggage"
                    type="text"
                    value={form.luggageCapacity}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, luggageCapacity: e.target.value }))
                    }
                    placeholder={isVi ? 'VD: Cốp 20L / 2 vali' : 'e.g. 2 suitcases'}
                    disabled={saving}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1C2928]">
                <input
                  type="checkbox"
                  checked={form.licenseRequired}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, licenseRequired: e.target.checked }))
                  }
                  disabled={saving}
                  className="h-4 w-4 accent-[#174B4A]"
                />
                <span>{isVi ? 'Yêu cầu giấy phép lái xe hợp lệ' : 'Valid driver license required'}</span>
              </label>
            </div>
          )}

          {isRestaurant && (
            <div className="space-y-3 rounded-xl border border-[#DCE2DD] bg-[#F7F8F6] p-4">
              <p className="text-xs font-extrabold text-[#1C2928]">
                {isVi ? 'Thông tin nhà hàng (tùy chọn)' : 'Dining Details (optional)'}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="attr-cuisine" className="block text-[11px] font-bold text-[#5B6E69]">
                    {isVi ? 'Phong cách ẩm thực' : 'Cuisine'}
                  </label>
                  <input
                    id="attr-cuisine"
                    type="text"
                    value={form.cuisine}
                    onChange={(e) => setForm((prev) => ({ ...prev, cuisine: e.target.value }))}
                    placeholder={isVi ? 'VD: Hải sản, Đặc sản miền Trung' : 'e.g. Seafood, Local'}
                    disabled={saving}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="attr-serving" className="block text-[11px] font-bold text-[#5B6E69]">
                    {isVi ? 'Quy mô phục vụ' : 'Serving Size'}
                  </label>
                  <input
                    id="attr-serving"
                    type="text"
                    value={form.servingSize}
                    onChange={(e) => setForm((prev) => ({ ...prev, servingSize: e.target.value }))}
                    placeholder={isVi ? 'VD: 2–6 khách / bàn' : 'e.g. 2-6 guests'}
                    disabled={saving}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="attr-reservation" className="block text-[11px] font-bold text-[#5B6E69]">
                    {isVi ? 'Loại đặt chỗ' : 'Reservation Type'}
                  </label>
                  <input
                    id="attr-reservation"
                    type="text"
                    value={form.reservationType}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, reservationType: e.target.value }))
                    }
                    placeholder={isVi ? 'VD: Đặt bàn trước / Phòng VIP' : 'e.g. Table / VIP Room'}
                    disabled={saving}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Fulfilment & Cancellation Policy */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="service-location" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Địa điểm nhận xe / phục vụ' : 'Fulfilment Location'}
              </label>
              <input
                id="service-location"
                type="text"
                maxLength={300}
                value={form.fulfilmentLocationLabel}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fulfilmentLocationLabel: e.target.value }))
                }
                placeholder={isVi ? 'VD: Nhận tại cửa hàng hoặc giao sân bay' : 'e.g. Storefront or airport delivery'}
                disabled={saving}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="service-cancellation" className="block text-xs font-bold text-[#1C2928]">
                {isVi ? 'Chính sách hủy' : 'Cancellation Policy'}
              </label>
              <input
                id="service-cancellation"
                type="text"
                maxLength={500}
                value={form.cancellationPolicySummary}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, cancellationPolicySummary: e.target.value }))
                }
                placeholder={isVi ? 'VD: Miễn phí hủy trước 12 giờ' : 'e.g. Free cancellation 12h prior'}
                disabled={saving}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="service-instructions" className="block text-xs font-bold text-[#1C2928]">
              {isVi ? 'Hướng dẫn nhận dịch vụ / lưu ý cho khách' : 'Pickup / Arrival Instructions'}
            </label>
            <textarea
              id="service-instructions"
              rows={2}
              maxLength={1000}
              value={form.pickupOrArrivalInstructions}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, pickupOrArrivalInstructions: e.target.value }))
              }
              placeholder={
                isVi
                  ? 'VD: Vui lòng mang theo CCCD bản gốc khi nhận xe hoặc đến trước 10 phút.'
                  : 'e.g. Please bring a valid ID or arrive 10 minutes early.'
              }
              disabled={saving}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#EDF1EE] pt-4">
            <button
              type="submit"
              disabled={saving || uploadingPhoto || !profile?.linkedPois.length}
              className={BTN_PRIMARY}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {editingId !== null ? 'save' : 'add_circle'}
              </span>
              <span>
                {saving
                  ? isVi ? 'Đang lưu…' : 'Saving…'
                  : editingId !== null
                  ? isVi ? 'Lưu cập nhật dịch vụ' : 'Save Changes'
                  : isVi ? 'Tạo dịch vụ ngay' : 'Create Service'}
              </span>
            </button>
          </div>
        </form>

        {/* TM-231 S2: only an existing service has a payment policy to change. */}
        {editingId !== null && <PaymentPolicyPanel serviceId={editingId} isVi={isVi} />}
      </div>
    </section>
  );
}

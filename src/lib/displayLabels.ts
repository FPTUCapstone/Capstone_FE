/**
 * Vietnamese display labels for backend wire values. Wire values stay in English; these maps
 * are presentation only and fall back to the raw value for unknown keys.
 */
const ROLE_LABELS: Record<string, string> = {
  Traveler: 'Du khách',
  TourOperator: 'Đơn vị tổ chức tour',
  ServiceProvider: 'Đối tác dịch vụ',
  Administrator: 'Quản trị viên',
  Staff: 'Nhân viên',
};

const ITINERARY_STATUS_LABELS: Record<string, string> = {
  Draft: 'Bản nháp',
  Active: 'Đang hoạt động',
  Accepted: 'Đã chốt',
  Completed: 'Hoàn tất',
  Cancelled: 'Đã hủy',
  Archived: 'Đã lưu trữ',
  Expired: 'Đã hết hạn',
  Inactive: 'Ngừng hoạt động',
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

export function itineraryStatusLabel(status: string): string {
  return ITINERARY_STATUS_LABELS[status] ?? status;
}

const ONBOARDING_STATUS_LABELS: Record<string, string> = {
  PendingEmailVerification: 'Chờ xác minh email',
  PendingApproval: 'Chờ duyệt',
  PendingContractSignature: 'Chờ ký hợp đồng',
  Approved: 'Đã duyệt',
  Rejected: 'Bị từ chối',
  Submitted: 'Đã nộp',
  Active: 'Đang hoạt động',
  Locked: 'Đã khóa',
  Inactive: 'Ngừng hoạt động',
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  BusinessLicense: 'Giấy phép kinh doanh',
  TaxCode: 'Giấy tờ mã số thuế',
  Other: 'Giấy tờ khác',
};

/** Trạng thái hồ sơ, tài khoản và giấy tờ của đối tác trong quá trình đăng ký. */
export function onboardingStatusLabel(status: string): string {
  return ONBOARDING_STATUS_LABELS[status] ?? status;
}

export function documentTypeLabel(documentType: string): string {
  return DOCUMENT_TYPE_LABELS[documentType] ?? documentType;
}

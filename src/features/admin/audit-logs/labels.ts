const actions: Record<string, string> = {
  POI_CREATE: 'Tạo địa điểm',
  ApproveOperatorApplication: 'Duyệt hồ sơ nhà điều hành',
  RejectOperatorApplication: 'Từ chối hồ sơ nhà điều hành',
  AUTH_SIGN_OUT: 'Đăng xuất',
  TOUR_APPROVED: 'Duyệt tour',
  TOUR_PENDING_CHANGE_CANCELLED: 'Hủy thay đổi đang chờ duyệt',
  TOUR_SUBMIT_FOR_REVIEW: 'Gửi tour để kiểm duyệt',
  TOUR_DRAFT_UPDATED: 'Cập nhật bản nháp tour',
  TOUR_MEDIA_UPLOAD: 'Tải ảnh tour',
  TOUR_MEDIA_METADATA_UPDATED: 'Cập nhật thông tin ảnh tour',
  TOUR_MEDIA_REORDERED: 'Sắp xếp lại ảnh tour',
  TOUR_MEDIA_DELETED: 'Xóa ảnh tour',
};

const entities: Record<string, string> = {
  POI: 'Địa điểm',
  OperatorProfile: 'Hồ sơ nhà điều hành',
  TourMedia: 'Ảnh tour',
  RefreshToken: 'Mã làm mới phiên',
  Tour: 'Tour',
  User: 'Tài khoản',
};

export const auditActionLabel = (value: string) => actions[value] ?? value;
export const auditEntityLabel = (value: string) => entities[value] ?? value;

export function auditResultLabel(value: string | null | undefined) {
  if (value === 'Success') return 'Thành công';
  if (value === 'Failure') return 'Thất bại';
  return value ? 'Kết quả khác' : '—';
}

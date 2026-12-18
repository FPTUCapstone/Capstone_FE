import { PREFERENCE_ERROR_CODES } from '../travelPreferencesTypes';

/**
 * UC-09 message catalog (team decision D-04, CR-09).
 *
 * - `locked`: SRS §5.3 Application Messages, copied verbatim. Never edit the wording here.
 * - `catalog`: team-owned text for messages that SRS does not define or defines incorrectly.
 *   These are not read from dbo.Messages.
 */
export const preferenceMessages = {
  locked: {
    MSG21: 'Đã lưu sở thích du lịch. TripMate sẽ cá nhân hóa gợi ý cho bạn!',
    MSG23: 'Bạn có thay đổi chưa lưu. Bạn có chắc muốn rời trang mà không lưu?',
    MSG125: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
    MSG126: 'Bạn không có quyền sử dụng chức năng này.',
    MSG127:
      'TripMate tạm thời không thể xử lý yêu cầu của bạn. Vui lòng kiểm tra kết nối và thử lại.',
  },
  catalog: {
    errors: {
      [PREFERENCE_ERROR_CODES.invalidOption]: 'Lựa chọn này không còn khả dụng. Vui lòng chọn từ danh sách hiện tại.',
      [PREFERENCE_ERROR_CODES.tooManyInterests]: 'Bạn có thể chọn tối đa 10 sở thích.',
      [PREFERENCE_ERROR_CODES.foodNoRestrictionExclusive]:
        'Không thể chọn “Không kiêng cữ” cùng với chế độ ăn khác.',
      [PREFERENCE_ERROR_CODES.valueTooLong]: 'Các giá trị đã chọn quá dài. Vui lòng bỏ bớt lựa chọn.',
    } as Record<string, string>,
    unknownField: 'Một số giá trị không hợp lệ. Vui lòng kiểm tra lại lựa chọn.',
    clearConfirm: 'Bỏ chọn tất cả sở thích? Thay đổi chỉ được lưu sau khi bạn bấm “Lưu sở thích”.',
    emptyInterests: 'Chưa có danh sách sở thích. Bạn vẫn có thể lưu các tùy chọn khác.',
  },
} as const;

/** Resolves a backend error code to catalog text; unknown codes use the fallback. */
export function preferenceErrorText(code: string | undefined): string {
  if (code === PREFERENCE_ERROR_CODES.forbidden) return preferenceMessages.locked.MSG126;
  return (code && preferenceMessages.catalog.errors[code]) || preferenceMessages.catalog.unknownField;
}

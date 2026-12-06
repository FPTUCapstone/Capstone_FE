const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

/**
 * Server text (ProblemDetails title/detail, field errors) is shown only when it is already
 * Vietnamese. English technical text returns undefined so the caller's Vietnamese fallback is used.
 */
export function vietnameseText(value: unknown): string | undefined {
  return typeof value === 'string' && VIETNAMESE.test(value.normalize('NFC')) ? value : undefined;
}

/** Lỗi hiện cho người dùng: chỉ giữ thông điệp tiếng Việt, còn lại (vd "Failed to fetch") dùng câu thay thế. */
export function errorText(error: unknown, fallback: string): string {
  return vietnameseText(error instanceof Error ? error.message : undefined) ?? fallback;
}

/**
 * TM-245: carry a Guest's in-app return target (for example `/tours/5/book`)
 * through sign-in, registration and email verification.
 *
 * This only forwards plain in-app paths. The sign-in page still makes the
 * final role-aware decision with `resolveSafeReturnPath`.
 */
export function sanitizeReturnUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

/** Appends `returnUrl` to [path] when the target is safe; otherwise returns [path] unchanged. */
export function withReturnUrl(path: string, returnUrl: string | null | undefined): string {
  const safe = sanitizeReturnUrl(returnUrl);
  if (!safe) return path;
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}returnUrl=${encodeURIComponent(safe)}`;
}

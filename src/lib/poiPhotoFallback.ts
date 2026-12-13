/**
 * Resolves a cover photo URL for a POI or Stay facility, falling back to
 * bundled regional landmark artwork in `public/images/landing/` when the API
 * does not return an explicit photo URL.
 */
export function resolvePoiCoverImage(
  name?: string | null,
  context?: string | null,
  directUrl?: string | null,
): string | null {
  const explicit = directUrl?.trim();
  if (explicit) return explicit;

  const haystack = `${name ?? ''} ${context ?? ''}`.toLowerCase();
  if (!haystack.trim()) return null;

  if (
    haystack.includes('huế') ||
    haystack.includes('hue') ||
    haystack.includes('cố đô') ||
    haystack.includes('đại nội') ||
    haystack.includes('ngọ môn') ||
    haystack.includes('thiên mụ') ||
    haystack.includes('khải định') ||
    haystack.includes('tự đức') ||
    haystack.includes('minh mạng') ||
    haystack.includes('tràng tiền') ||
    haystack.includes('sông hương')
  ) {
    return '/images/landing/hue_ngo_mon.jpg';
  }

  if (
    haystack.includes('hội an') ||
    haystack.includes('hoi an') ||
    haystack.includes('phố cổ') ||
    haystack.includes('bạch đằng') ||
    haystack.includes('cửa đại') ||
    haystack.includes('thu bồn') ||
    haystack.includes('cù lao chàm') ||
    haystack.includes('chùa cầu')
  ) {
    return '/images/landing/hoian_ancient_town.jpg';
  }

  if (
    haystack.includes('sơn trà') ||
    haystack.includes('son tra') ||
    haystack.includes('linh ứng') ||
    haystack.includes('bãi bụt')
  ) {
    return '/images/landing/hero-danang-sontra.jpg';
  }

  if (
    haystack.includes('đà nẵng') ||
    haystack.includes('da nang') ||
    haystack.includes('cầu rồng') ||
    haystack.includes('mỹ khê') ||
    haystack.includes('ngũ hành sơn') ||
    haystack.includes('bà nà') ||
    haystack.includes('hải châu') ||
    haystack.includes('sông hàn')
  ) {
    return '/images/landing/danang_dragon_bridge.jpg';
  }

  return null;
}

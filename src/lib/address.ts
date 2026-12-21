/** "…, Đà Nẵng, 550000, Việt Nam" → "…, Đà Nẵng, Việt Nam" (BUG-13). House numbers keep their digits. */
export function withoutPostcode(address: string): string {
  return address.replace(/,?\s+\d{5,6}(?=\s*(?:,|$))/g, '');
}

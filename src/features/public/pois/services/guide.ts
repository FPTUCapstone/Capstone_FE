import { safeHttpsUrl } from '@/lib/safeUrl';
import { isRecord } from '@/lib/typeGuards';

const headings = {
  highlights: 'Điểm nổi bật', activities: 'Trải nghiệm', bestTimes: 'Thời điểm nên đi',
  amenities: 'Tiện ích', audiences: 'Phù hợp với', prices: 'Chi phí tham khảo',
  access: 'Cách đến', rules: 'Quy định', faq: 'Câu hỏi thường gặp',
};
const amenities = new Map(Object.entries({ parking: 'Đỗ xe', shower: 'Tắm tráng', shade: 'Bóng râm',
  restroom: 'Nhà vệ sinh', wheelchairAccess: 'Lối đi cho xe lăn' }));
const states = new Map(Object.entries({ yes: 'Có', no: 'Không', unknown: 'Chưa rõ' }));
export type Guide = {
  sections: { id: string; heading: string; lines: string[] }[];
  sources: { publisher: string; url: string; fieldPath: string }[];
  credits: { photoId: number; alt: string; credit: string; license: string; url: string }[];
};
const text = (x: unknown): x is string => typeof x === 'string' && Boolean(x.trim());
const live = (x: unknown) => text(x) && Date.parse(x) > Date.now();

function format(key: string, item: unknown) {
  if (!isRecord(item)) return text(item) && ['highlights','bestTimes','audiences','access','rules'].includes(key) ? item.trim() : '';
  if (key === 'activities' && text(item.title)) return [item.title,
    typeof item.minutes === 'number' && item.minutes > 0 ? item.minutes + ' phút' : '',
    text(item.notes) ? item.notes : ''].filter(Boolean).join(' · ');
  if (key === 'faq' && text(item.question) && text(item.answer)) return item.question + ' — ' + item.answer;
  if (key === 'amenities') {
    const code = amenities.get(String(item.code));
    const state = states.get(String(item.state));
    if (code && state) return code + ' · ' + state;
  }
  if (key === 'prices' && text(item.label) && text(item.unit) && item.currency === 'VND' && live(item.validUntil)) {
    const { amountMin: min, amountMax: max } = item;
    if (typeof min !== 'number' || !Number.isFinite(min) || min < 0 ||
      (max != null && (typeof max !== 'number' || !Number.isFinite(max) || max < min))) return '';
    return item.label + ' · ' + min.toLocaleString('vi-VN') +
      (typeof max === 'number' ? '–' + max.toLocaleString('vi-VN') : '') + ' đ/' + item.unit;
  }
  return '';
}

export function parseGuide(raw: unknown): Guide | null {
  if (!isRecord(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.sources)) return null;
  const result: Guide = { sections: [], sources: [], credits: [] };
  const sources = raw.sources.flatMap(s => {
    if (!isRecord(s) || !text(s.url) || !text(s.publisher) || !text(s.fieldPath) || !live(s.validUntil)) return [];
    const url = safeHttpsUrl(s.url);
    return url && !new URL(url).username && !new URL(url).password ? [{ url, publisher: s.publisher, fieldPath: s.fieldPath }] : [];
  });
  for (const [id, heading] of Object.entries({ ...headings, photoCredits: '' })) {
    const rows = raw[id];
    if (!Array.isArray(rows)) continue;
    const lines: string[] = [];
    rows.forEach((item: unknown, i: number) => {
      const path = id + '[' + i + ']';
      const matches = sources.filter(s => s.fieldPath === path || s.fieldPath.startsWith(path + '.'));
      if (!matches.length) return;
      if (id === 'photoCredits') {
        if (!isRecord(item) || typeof item.photoId !== 'number' || !text(item.alt) ||
            !text(item.credit) || !text(item.license) || !text(item.url) || !safeHttpsUrl(item.url)) return;
        result.credits.push({ photoId: item.photoId, alt: item.alt, credit: item.credit, license: item.license, url: item.url });
      } else {
        const line = format(id, item);
        if (!line) return;
        lines.push(line);
      }
      result.sources.push(...matches);
    });
    if (lines.length) result.sections.push({ id, heading, lines });
  }
  return result.sources.length ? result : null;
}

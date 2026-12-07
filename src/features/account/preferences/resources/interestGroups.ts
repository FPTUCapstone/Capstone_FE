import type { InterestOption } from '../travelPreferencesTypes';

export type InterestGroupId = 'culture' | 'nature' | 'culinary' | 'activities' | 'style' | 'other';

export interface InterestGroupMeta {
  id: InterestGroupId;
  label: string;
  icon: string;
}

export interface InterestOptionWithLabel {
  option: InterestOption;
  label: string;
}

export interface InterestGroupSection extends InterestGroupMeta {
  items: InterestOptionWithLabel[];
}

export const INTEREST_GROUP_ORDER: readonly InterestGroupMeta[] = [
  { id: 'culture', label: 'Văn hóa & Di sản', icon: 'museum' },
  { id: 'nature', label: 'Thiên nhiên & Biển', icon: 'landscape' },
  { id: 'culinary', label: 'Ẩm thực & Đồ uống', icon: 'restaurant' },
  { id: 'activities', label: 'Hoạt động & Khám phá', icon: 'explore' },
  { id: 'style', label: 'Đồng hành & Phong cách', icon: 'groups' },
  { id: 'other', label: 'Chủ đề khác', icon: 'sell' },
];

const GROUP_TOKENS: Record<Exclude<InterestGroupId, 'other'>, readonly string[]> = {
  culture: [
    'culture',
    'heritage',
    'history',
    'museum',
    'architecture',
    'van hoa',
    'di san',
    'lich su',
    'bao tang',
    'kien truc',
    'tam linh',
    'nghe thuat',
    'thu cong',
    'am nhac',
    'dia phuong',
  ],
  nature: [
    'beach',
    'nature',
    'bien',
    'bai bien',
    'thien nhien',
    'ngam canh',
    'ngam binh minh',
    'ngam hoang hon',
    'ngoai troi',
    'da ngoai',
    'di bo',
  ],
  culinary: [
    'culinary',
    'am thuc',
    'hai san',
    'banh mi',
    'banh xeo',
    'bun',
    'pho',
    'mi quang',
    'cao lau',
    'com',
    'nem lui',
    'an vat',
    'an chay',
    'an trua',
    'an toi',
    'do ngot',
    'do uong',
    'ca phe',
    'tra sua',
    'nhau',
    'duong pho',
  ],
  activities: [
    'adventure',
    'photography',
    'shopping',
    'relaxation',
    'phieu luu',
    'chup anh',
    'mua sam',
    'thu gian',
    'giai tri',
    'kham pha',
    'tham quan',
    'cheo sup',
    'hoat dong duoi nuoc',
    'the thao',
    've dem',
    'trong nha',
    'noi bat',
  ],
  style: [
    'gia dinh',
    'cap doi',
    'nhom ban',
    'du lich mot minh',
    'tre em',
    'de tiep can',
    'mien phi',
    'tiet kiem',
    'sang trong',
  ],
};

const TOKEN_TO_GROUP: ReadonlyMap<string, InterestGroupId> = (() => {
  const map = new Map<string, InterestGroupId>();
  for (const [groupId, tokens] of Object.entries(GROUP_TOKENS) as Array<
    [Exclude<InterestGroupId, 'other'>, readonly string[]]
  >) {
    for (const token of tokens) {
      map.set(token, groupId);
    }
  }
  return map;
})();

/** Folds Vietnamese text to lowercase ASCII for diacritic-insensitive matching. */
export function foldVietnamese(value: string): string {
  return value
    .trim()
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function getInterestGroupId(option: InterestOption, displayLabel: string): InterestGroupId {
  return (
    TOKEN_TO_GROUP.get(foldVietnamese(option.key)) ??
    TOKEN_TO_GROUP.get(foldVietnamese(displayLabel)) ??
    'other'
  );
}

export function matchesInterestQuery(
  option: InterestOption,
  displayLabel: string,
  query: string,
): boolean {
  const foldedQuery = foldVietnamese(query);
  if (!foldedQuery) return true;
  return (
    foldVietnamese(displayLabel).includes(foldedQuery) ||
    foldVietnamese(option.key).includes(foldedQuery)
  );
}

export function groupInterestOptions(
  options: readonly InterestOption[],
  getLabel: (option: InterestOption) => string,
): InterestGroupSection[] {
  const buckets = new Map<InterestGroupId, InterestOptionWithLabel[]>();
  for (const meta of INTEREST_GROUP_ORDER) {
    buckets.set(meta.id, []);
  }

  for (const option of options) {
    const label = getLabel(option);
    const groupId = getInterestGroupId(option, label);
    buckets.get(groupId)!.push({ option, label });
  }

  const sections: InterestGroupSection[] = [];
  for (const meta of INTEREST_GROUP_ORDER) {
    const items = buckets.get(meta.id)!;
    if (items.length === 0) continue;
    items.sort((a, b) => a.label.localeCompare(b.label, 'vi'));
    sections.push({ ...meta, items });
  }

  return sections;
}

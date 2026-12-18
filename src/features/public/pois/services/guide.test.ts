import { expect, it } from 'vitest';
import { parseGuide } from './guide';

it('keeps only supported, sourced, unexpired blocks', () => {
  const source = { publisher: 'Office', url: 'https://example.org/path', validUntil: '2099-01-01T00:00:00Z' };
  const data = { schemaVersion: 1, highlights: ['Keep', 'Expired', 'Unsafe'], activities: [null], prices: {},
    sources: [{ ...source, fieldPath: 'highlights[0]' },
      { ...source, fieldPath: 'highlights[1]', validUntil: '2020-01-01T00:00:00Z' },
      { ...source, fieldPath: 'highlights[2]', url: 'javascript:alert(1)' }] };
  expect(parseGuide(null)).toBeNull();
  expect(parseGuide({ ...data, schemaVersion: 2 })).toBeNull();
  expect(parseGuide(data)?.sections).toEqual([{ id: 'highlights', heading: 'Điểm nổi bật', lines: ['Keep'] }]);
  expect(parseGuide(data)?.sources).toHaveLength(1);
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CreatePoiRequest } from '../types/poi';
import { createPoi } from './poi-api';
import { validateCommercialReference, validatePoiPhotos } from './poi-contract';

const poi: CreatePoiRequest = {
  name: 'Tourist restaurant',
  categoryId: 3,
  latitude: 16,
  longitude: 108,
  address: null,
  description: null,
  indoorOutdoor: 'Mixed',
  averageVisitDurationMinutes: 60,
  hasShelter: true,
  openingHours: [],
  tagIds: [],
  confirmDuplicate: false,
  estimatedVisitCost: 120_000,
  commercialSourceUrl: 'https://example.com/menu',
};

describe('Create POI photos and commercial reference', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the photo and commercial reference together as multipart', async () => {
    const mock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ id: 9, name: poi.name, status: 'Active' }, { status: 201 }),
    );
    vi.stubGlobal('fetch', mock);
    const photo = new File(['photo'], 'restaurant.png', { type: 'image/png' });

    expect((await createPoi(poi, [photo])).id).toBe(9);
    const [path, init] = mock.mock.calls[0];
    expect(path).toBe('/api/admin/pois/with-photos');
    expect(init?.headers).toBeUndefined();
    const form = init?.body as FormData;
    expect(JSON.parse(form.get('poi') as string)).toEqual(poi);
    expect(form.getAll('photos')).toEqual([photo]);
  });

  it('validates the upload type and requires a source when a reference price is supplied', () => {
    expect(validatePoiPhotos([new File(['test'], 'test.txt', { type: 'text/plain' })])).toBe('Tải lên tối đa 4 ảnh JPG, PNG hoặc WebP, tổng dung lượng không quá 4 MB.');
    expect(validateCommercialReference('120000', '')).not.toBeNull();
    expect(validateCommercialReference('120000', 'https://example.com/menu')).toBeNull();
  });

  it('shows Vietnamese fallback messages for invalid photo and commercial metadata responses', async () => {
    const mock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ errorCode: 'Poi.InvalidPhoto' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ errorCode: 'Poi.InvalidCommercialMetadata' }, { status: 400 }));
    vi.stubGlobal('fetch', mock);

    await expect(createPoi(poi, [new File(['photo'], 'photo.png', { type: 'image/png' })]))
      .rejects.toThrow('Tải lên tối đa 4 ảnh JPG, PNG hoặc WebP, tổng dung lượng không quá 4 MB.');
    await expect(createPoi(poi))
      .rejects.toThrow('Nhập giá tham khảo bằng VND (số nguyên) và URL nguồn hợp lệ cho danh mục thương mại.');
  });
});

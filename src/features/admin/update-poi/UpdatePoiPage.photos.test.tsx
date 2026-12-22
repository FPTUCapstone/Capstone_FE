import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON, UPDATED_AT_VERBATIM } from './fixtures/admin-poi-detail.fixture';

const { loadDetail, save, loadCatalogue } = vi.hoisted(() => ({ loadDetail: vi.fn(), save: vi.fn(), loadCatalogue: vi.fn() }));
vi.mock('./services/update-poi-api', async (original) => ({
  ...await original<typeof import('./services/update-poi-api')>(), loadPoiDetail: loadDetail, submitPoiUpdate: save,
  loadOpeningExceptions: async () => [],
}));
vi.mock('@/features/admin/create-poi/services/poi-api', async (original) => ({
  ...await original<typeof import('@/features/admin/create-poi/services/poi-api')>(), loadCatalogue,
}));
import { UpdatePoiPage } from './UpdatePoiPage';
import { UpdatePoiApiError } from './services/update-poi-api';

const photo = { id: 11, url: 'https://images.example/beach.jpg', caption: 'Beach', sortOrder: 0 };
const detail = (photoCount = 1) => ({
  ...JSON.parse(ADMIN_POI_DETAIL_JSON),
  photos: Array.from({ length: photoCount }, (_, index) => ({
    ...photo,
    id: photo.id + index,
    url: index === 0 ? photo.url : `https://images.example/beach-${index + 1}.jpg`,
    caption: index === 0 ? photo.caption : `Beach ${index + 1}`,
    sortOrder: index,
  })),
});
const file = (name = 'new.jpg') => new File(['image'], name, { type: 'image/jpeg' });
const choose = (label: string, files: File[]) => fireEvent.change(screen.getByLabelText(label), { target: { files } });
const open = async (inactive = false, photoCount = 1) => {
  if (inactive) loadDetail.mockResolvedValue({ ...detail(photoCount), status: 'Inactive' });
  else loadDetail.mockResolvedValue(detail(photoCount));
  render(<UpdatePoiPage poiId="42" role="Administrator" />);
  await screen.findByDisplayValue('My Khe Beach');
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
  loadDetail.mockResolvedValue(detail());
  loadCatalogue.mockResolvedValue({ categories: [{ id: 3, name: 'Beach' }], tags: [{ id: 1, name: 'Family' }, { id: 4, name: 'Sunset' }] });
  save.mockResolvedValue({ messageCode: 'MSG192', message: 'Saved', changedFields: ['photos'], poi: { ...detail(), photos: [{ ...photo, id: 12 }], updatedAtUtc: '2026-12-05T01:00:00.1234567+00:00' } });
});
afterEach(() => vi.unstubAllGlobals());

describe('administrator POI photo editing', () => {
  it('shows existing photos; adds with preview and retains originals until Save Changes', async () => {
    await open();
    expect(screen.getByAltText('Beach').getAttribute('src')).toBe(photo.url);
    const selected = file();
    choose('Thêm ảnh địa điểm', [selected]);
    expect(screen.getByAltText('new.jpg').getAttribute('src')).toBe('blob:preview');
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('42', expect.objectContaining({ retainedPhotoIds: [11], expectedUpdatedAtUtc: UPDATED_AT_VERBATIM }), [selected]));
    await screen.findByText('Cập nhật địa điểm thành công.');
    expect(screen.queryByAltText('new.jpg')).toBeNull();
  });

  it('replaces a chosen photo and sends the remaining IDs; Reset restores the original', async () => {
    await open();
    const selected = file('replacement.jpg');
    choose('Thay ảnh 1', [selected]);
    expect(screen.queryByAltText('Beach')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy thay đổi' }));
    expect(screen.getByAltText('Beach')).toBeTruthy();
    expect(screen.queryByAltText('replacement.jpg')).toBeNull();
    choose('Thay ảnh 1', [selected]);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('42', expect.objectContaining({ retainedPhotoIds: [] }), [selected]));
  });

  it('keeps the selected draft after a failed save for retry', async () => {
    save.mockRejectedValueOnce(new UpdatePoiApiError('unavailable', 503));
    await open();
    const selected = file();
    choose('Thêm ảnh địa điểm', [selected]);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByRole('alert');
    expect(screen.getByAltText('new.jpg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1][2]).toEqual([selected]);
  });

  it('restores the original photo when cancelling a selected replacement', async () => {
    await open();
    choose('Thay ảnh 1', [file('replacement.jpg')]);
    expect(screen.queryByAltText('Beach')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ ảnh đã chọn 1' }));
    expect(screen.getByAltText('Beach')).toBeTruthy();
    expect(screen.queryByAltText('replacement.jpg')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('42', expect.objectContaining({ retainedPhotoIds: [11] }), []));
  });

  it('rejects invalid files and more than four total photos without changing saved photos', async () => {
    await open();
    choose('Thêm ảnh địa điểm', [new File(['text'], 'bad.txt', { type: 'text/plain' })]);
    expect(screen.getByRole('alert').textContent).toMatch(/JPG, PNG hoặc WebP/);
    expect(screen.queryByAltText('bad.txt')).toBeNull();
    choose('Thêm ảnh địa điểm', [file('1.jpg'), file('2.jpg'), file('3.jpg'), file('4.jpg')]);
    expect(screen.getByRole('alert').textContent).toMatch(/4 ảnh/i);
    expect(screen.getByAltText('Beach')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('allows replacing one of five persisted photos but rejects adding a sixth', async () => {
    await open(false, 5);
    expect(screen.getByText(/Tối đa 5 ảnh/)).toBeTruthy();

    const replacement = file('replacement.jpg');
    choose('Thay ảnh 1', [replacement]);
    expect(screen.getByAltText('replacement.jpg')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    choose('Thêm ảnh địa điểm', [file('sixth.jpg')]);
    expect(screen.getByRole('alert').textContent).toMatch(/5 ảnh/);
    expect(screen.queryByAltText('sixth.jpg')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(
      '42',
      expect.objectContaining({ retainedPhotoIds: [12, 13, 14, 15] }),
      [replacement],
    ));
  });

  it('makes photos read-only for inactive POIs', async () => {
    await open(true);
    expect((screen.getByLabelText('Thêm ảnh địa điểm') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Thay ảnh 1') as HTMLInputElement).disabled).toBe(true);
  });

  it('clears photo validation errors when resetting an invalid selection', async () => {
    await open();
    choose('Thêm ảnh địa điểm', [new File(['text'], 'bad.txt', { type: 'text/plain' })]);
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy thay đổi' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByAltText('Beach')).toBeTruthy();
  });

  it('rejects an oversized batch and releases preview URLs on Reset', async () => {
    await open();
    choose('Thêm ảnh địa điểm', [new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'large.jpg', { type: 'image/jpeg' })]);
    expect(screen.getByRole('alert').textContent).toMatch(/không quá 4 MB/);
    expect(screen.queryByAltText('large.jpg')).toBeNull();
    choose('Thêm ảnh địa điểm', [file()]);
    expect(screen.getByAltText('new.jpg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy thay đổi' }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

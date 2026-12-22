import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON, UPDATED_AT_VERBATIM } from './fixtures/admin-poi-detail.fixture';
import type { AdminPoiDetail } from './types/update-poi';

const { loadPoiDetailMock, loadCatalogueMock, submitPoiContactMock, submitPoiUpdateMock } = vi.hoisted(() => ({
  loadPoiDetailMock: vi.fn(),
  loadCatalogueMock: vi.fn(),
  submitPoiContactMock: vi.fn(),
  submitPoiUpdateMock: vi.fn(),
}));

vi.mock('./services/update-poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/update-poi-api')>();
  return { ...actual, loadPoiDetail: loadPoiDetailMock, submitPoiContact: submitPoiContactMock, submitPoiUpdate: submitPoiUpdateMock, loadOpeningExceptions: async () => [] };
});
vi.mock('@/features/admin/create-poi/services/poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/admin/create-poi/services/poi-api')>();
  return { ...actual, loadCatalogue: loadCatalogueMock };
});

import { UpdatePoiApiError } from './services/update-poi-api';
import { UpdatePoiPage } from './UpdatePoiPage';
import { validateContact } from './components/PoiContactSection';

const detail = (patch: Partial<AdminPoiDetail> = {}): AdminPoiDetail => ({ ...(JSON.parse(ADMIN_POI_DETAIL_JSON) as AdminPoiDetail), ...patch });
const catalogue = { categories: [{ id: 3, name: 'Beach' }], tags: [{ id: 1, name: 'Family' }, { id: 4, name: 'Sunset' }] };
const NEW_VERSION = '2026-12-12T08:00:00.7654321+00:00';

beforeEach(() => {
  vi.clearAllMocks();
  loadPoiDetailMock.mockResolvedValue(detail({ phoneNumber: null, websiteUrl: 'https://mykhe.example/' }));
  loadCatalogueMock.mockResolvedValue(catalogue);
});

const ready = async () => {
  render(<UpdatePoiPage poiId="42" role="Staff" />);
  await screen.findByDisplayValue('My Khe Beach');
};

describe('UpdatePoiPage contact section', () => {
  it('previews an imported link, validates overrides and submits both fields', async () => {
    const cid = 'https://www.google.com/maps?cid=123';
    loadPoiDetailMock.mockResolvedValue(detail({ suggestedGoogleMapsUrl: cid }));
    const url = 'https://maps.app.goo.gl/abc345';
    submitPoiContactMock.mockResolvedValue(detail({ googleMapsUrl: url, googlePlaceId: 'ChIJ123', updatedAtUtc: NEW_VERSION }));
    await ready();
    expect(screen.getByRole('link', { name: 'Xem trên Google Maps' }).getAttribute('href')).toBe(cid);
    const input = screen.getByLabelText('Liên kết Google Maps');
    fireEvent.change(input, { target: { value: 'https://google.com.evil.test/maps' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên hệ' }));
    expect(submitPoiContactMock).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: url } });
    fireEvent.change(screen.getByLabelText('Google Place ID'), { target: { value: 'ChIJ123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên hệ' }));
    await screen.findByText('Đã lưu thông tin liên hệ.');
    expect(submitPoiContactMock).toHaveBeenCalledWith('42', expect.objectContaining({
      googleMaps: { url, placeId: 'ChIJ123' }, expectedUpdatedAtUtc: UPDATED_AT_VERBATIM,
    }));
  });
  it('prefills the contact and saves only phone and website with the current version', async () => {
    submitPoiContactMock.mockResolvedValue(detail({ phoneNumber: '+84 236 3822 456', websiteUrl: 'https://mykhe.example/', updatedAtUtc: NEW_VERSION }));
    await ready();
    expect(screen.getByDisplayValue('https://mykhe.example/')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: ' +84 236 3822 456 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên hệ' }));

    expect(await screen.findByText('Đã lưu thông tin liên hệ.')).toBeTruthy();
    expect(submitPoiContactMock).toHaveBeenCalledWith('42', {
      phoneNumber: '+84 236 3822 456',
      websiteUrl: 'https://mykhe.example/',
      expectedUpdatedAtUtc: UPDATED_AT_VERBATIM,
    });
  });

  it('keeps the main draft and sends the new version with the next main save', async () => {
    submitPoiContactMock.mockResolvedValue(detail({ phoneNumber: '0236 3822 456', updatedAtUtc: NEW_VERSION }));
    submitPoiUpdateMock.mockResolvedValue({ messageCode: 'MSG192', message: 'ok', changedFields: ['name'], poi: detail({ name: 'Bãi biển Mỹ Khê', updatedAtUtc: NEW_VERSION }) });
    await ready();

    fireEvent.change(screen.getByLabelText(/Tên địa điểm/), { target: { value: 'Bãi biển Mỹ Khê' } });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0236 3822 456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên hệ' }));
    await screen.findByText('Đã lưu thông tin liên hệ.');

    expect(screen.getByDisplayValue('Bãi biển Mỹ Khê')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(submitPoiUpdateMock).toHaveBeenCalled());
    expect(submitPoiUpdateMock.mock.calls[0][1].expectedUpdatedAtUtc).toBe(NEW_VERSION);
  });

  it('blocks an invalid website before any request', async () => {
    await ready();
    fireEvent.change(screen.getByLabelText('Website'), { target: { value: 'mykhe.vn' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên hệ' }));

    expect(await screen.findByText(/Website phải là địa chỉ đầy đủ/)).toBeTruthy();
    expect(submitPoiContactMock).not.toHaveBeenCalled();
  });

  it('pressing Enter in a contact field saves the contact, not the whole POI', async () => {
    submitPoiContactMock.mockResolvedValue(detail({ phoneNumber: '0236 3822 456', updatedAtUtc: NEW_VERSION }));
    await ready();
    const phone = screen.getByLabelText('Số điện thoại');
    fireEvent.change(phone, { target: { value: '0236 3822 456' } });
    fireEvent.keyDown(phone, { key: 'Enter' });

    await waitFor(() => expect(submitPoiContactMock).toHaveBeenCalledTimes(1));
    expect(submitPoiUpdateMock).not.toHaveBeenCalled();
  });

  it('offers to reload the latest version when the contact save is stale', async () => {
    submitPoiContactMock.mockRejectedValue(new UpdatePoiApiError('stale', 409));
    await ready();
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0236 3822 456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu liên hệ' }));

    expect(await screen.findByRole('button', { name: /Tải phiên bản mới nhất/ })).toBeTruthy();
  });

  it('is read-only for an inactive POI', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ status: 'Inactive', phoneNumber: '0236 3822 456' }));
    await ready();

    expect((screen.getByLabelText('Số điện thoại') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Lưu liên hệ' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('validateContact', () => {
  it.each([
    ['0236 3822 456', '', {}],
    ['(0236) 382-2456', 'https://a.vn/', {}],
    ['', '', {}],
    ['12345', '', { phoneNumber: expect.any(String) }],
    ['84+236 3822 456', '', { phoneNumber: expect.any(String) }],
    ['', 'javascript:alert(1)', { websiteUrl: expect.any(String) }],
    ['', 'https://user:pw@a.vn', { websiteUrl: expect.any(String) }],
  ])('phone %j website %j', (phone, website, expected) => {
    expect(validateContact(phone, website)).toEqual(expected);
  });
});

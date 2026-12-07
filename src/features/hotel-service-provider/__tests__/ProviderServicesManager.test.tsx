import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderLocaleProvider, useProviderLocale } from '../components/common/ProviderLocaleContext';
import { ProviderServicesManager } from '../components/services/ProviderServicesManager';

function LocaleSwitcherHelper() {
  const { setLocale } = useProviderLocale('vi');
  return (
    <button type="button" onClick={() => setLocale('en')}>
      Switch EN
    </button>
  );
}

function renderWithLocale() {
  return render(
    <ProviderLocaleProvider defaultLocale="vi">
      <LocaleSwitcherHelper />
      <ProviderServicesManager />
    </ProviderLocaleProvider>
  );
}

describe('ProviderServicesManager', () => {
  afterEach(() => vi.restoreAllMocks());

  it('creates a new vehicle service and offers direct link to publish availability slots', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          providerId: 10,
          businessName: 'Da Nang Motorbike Hub',
          category: 'Vehicle',
          contactEmail: 'hub@example.com',
          contactPhone: '0901234567',
          linkedPois: [
            { poiId: 42, name: 'Cửa hàng xe Đà Nẵng', address: '123 Bạch Đằng', category: 'Vehicle', primaryImageUrl: null },
          ],
        })
      )
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(
        Response.json(
          {
            id: 77,
            poiId: 42,
            poiName: 'Cửa hàng xe Đà Nẵng',
            name: 'Honda AirBlade 160',
            category: 'Vehicle',
            description: 'Xe mới bảo dưỡng',
            priceAmount: 150000,
            currencyCode: 'VND',
            priceUnit: 'PerDay',
            priceIncludesTax: false,
            refundableDepositAmount: null,
            capacity: 5,
            availabilityStatus: 'Available',
            coverImageUrl: 'https://example.com/bike.jpg',
            fulfilmentLocationLabel: null,
            pickupOrArrivalInstructions: null,
            cancellationPolicySummary: null,
            attributes: {},
            futureOpenSlotCount: 0,
            lastUpdatedAtUtc: '2026-12-07T08:00:00Z',
          },
          { status: 201 }
        )
      );

    renderWithLocale();

    await screen.findByText('Da Nang Motorbike Hub');
    fireEvent.change(screen.getByLabelText(/Tên gói dịch vụ/i), {
      target: { value: 'Honda AirBlade 160' },
    });
    fireEvent.change(screen.getByLabelText(/Giá tham khảo/i), {
      target: { value: '150000' },
    });
    fireEvent.change(screen.getByLabelText(/dán đường dẫn ảnh HTTPS/i), {
      target: { value: 'https://example.com/bike.jpg' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Tạo dịch vụ ngay/i }));

    expect(await screen.findByText(/Đã tạo dịch vụ "Honda AirBlade 160"/i)).toBeDefined();
    const availabilityLink = screen.getByRole('link', { name: /Mở lịch phục vụ ngay/i });
    expect(availabilityLink.getAttribute('href')).toBe('/provider/availability?serviceId=77');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/provider/commercial-services',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('guides Hotel providers to the Stays workspace for photo and listing management', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          providerId: 11,
          businessName: 'Hội An Heritage Villa',
          category: 'Hotel',
          contactEmail: 'villa@example.com',
          contactPhone: '0909999999',
          linkedPois: [],
        })
      )
      .mockResolvedValueOnce(Response.json([]));

    renderWithLocale();

    await waitFor(() => {
      expect(screen.getByText(/Tài khoản Lưu trú quản lý ảnh/i)).toBeDefined();
    });
    expect(screen.getByRole('link', { name: /Mở quản lý lưu trú & tải ảnh/i }).getAttribute('href')).toBe(
      '/provider/stays'
    );
  });

  it('preserves unsaved form inputs across locale toggle and allows clearing cover image', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          providerId: 12,
          businessName: 'Sơn Trà Bike',
          category: 'Vehicle',
          contactEmail: 'bike@example.com',
          contactPhone: '0902223334',
          linkedPois: [
            { poiId: 50, name: 'Trạm xe Sơn Trà', address: null, category: 'Vehicle', primaryImageUrl: null },
          ],
        })
      )
      .mockResolvedValueOnce(Response.json([]));

    renderWithLocale();

    await screen.findByText('Sơn Trà Bike');
    const nameInput = screen.getByLabelText(/Tên gói dịch vụ/i) as HTMLInputElement;
    const urlInput = screen.getByLabelText(/dán đường dẫn ảnh HTTPS/i) as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: 'Yamaha Exciter 155' } });
    fireEvent.change(urlInput, { target: { value: 'https://example.com/exciter.jpg' } });

    // Toggle locale — should NOT re-fetch or wipe unsaved inputs!
    fireEvent.click(screen.getByRole('button', { name: 'Switch EN' }));
    expect(nameInput.value).toBe('Yamaha Exciter 155');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Clear cover photo preview
    fireEvent.click(screen.getByRole('button', { name: /Remove/i }));
    expect(urlInput.value).toBe('');
  });
});

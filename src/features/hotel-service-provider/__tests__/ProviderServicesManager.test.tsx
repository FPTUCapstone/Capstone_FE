import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('shows the payment policy panel only for a service that already exists (TM-231 S2)', async () => {
    const service = {
      id: 31, poiId: 42, poiName: 'Cửa hàng xe', name: 'Honda Vision', category: 'Vehicle', description: null, priceAmount: 120000,
      currencyCode: 'VND', priceUnit: 'PerDay', priceIncludesTax: false, refundableDepositAmount: null, capacity: 4,
      availabilityStatus: 'Available', coverImageUrl: null, fulfilmentLocationLabel: null, pickupOrArrivalInstructions: null,
      cancellationPolicySummary: null, attributes: {}, futureOpenSlotCount: 0, lastUpdatedAtUtc: '2026-12-07T08:00:00Z',
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/provider/profile') return Response.json({ providerId: 10, businessName: 'Hub', category: 'Vehicle', contactEmail: null, contactPhone: null, linkedPois: [{ poiId: 42, name: 'Cửa hàng xe', address: null, category: 'Vehicle', primaryImageUrl: null }] });
      if (url === '/api/provider/commercial-services/manage') return Response.json([service]);
      if (url === '/api/provider/commercial-services/31/payment-policy') return Response.json({ success: true, data: { serviceId: 31, paymentPolicy: 'PayAtVenue', depositPercent: null, channelStatus: 'NotConnected', onlinePaymentAvailable: false } });
      return Response.json({}, { status: 404 });
    });

    renderWithLocale();
    await screen.findByText('Hub');
    expect(screen.queryByRole('heading', { name: 'Thanh toán' })).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('payment-policy'))).toBe(false);

    fireEvent.click(await screen.findByRole('button', { name: /Chỉnh sửa|Sửa/i }));
    expect(await screen.findByRole('heading', { name: 'Thanh toán' })).toBeDefined();
    const full = await screen.findByRole('radio', { name: /Thanh toán trước toàn bộ/ });
    expect((full as HTMLInputElement).disabled).toBe(true);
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

  it('lets a Hotel provider manage its rooms below the Stays guidance (TM-231)', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({
        providerId: 11, businessName: 'Hội An Heritage Villa', category: 'Hotel', contactEmail: null, contactPhone: null,
        linkedPois: [{ poiId: 367, name: 'Hội An Heritage Villa', address: null, category: 'Hotel', primaryImageUrl: null }],
      }))
      .mockResolvedValueOnce(Response.json([{
        id: 5, poiId: 367, poiName: 'Hội An Heritage Villa', name: 'Deluxe Ocean', category: 'Hotel', description: null, priceAmount: 1200000,
        currencyCode: 'VND', priceUnit: 'PerNight', priceIncludesTax: true, refundableDepositAmount: null, capacity: 4,
        availabilityStatus: 'Available', coverImageUrl: null, fulfilmentLocationLabel: null, pickupOrArrivalInstructions: null,
        cancellationPolicySummary: null, attributes: {}, futureOpenSlotCount: 0, lastUpdatedAtUtc: '2026-12-07T08:00:00Z',
      }]));

    renderWithLocale();

    expect(await screen.findByText(/Tài khoản Lưu trú quản lý ảnh/i)).toBeDefined();
    expect(screen.getByRole('link', { name: /Mở quản lý lưu trú & tải ảnh/i }).getAttribute('href')).toBe('/provider/stays');
    expect(screen.getByRole('heading', { name: 'Phòng của tôi' })).toBeDefined();
    expect(within(screen.getByRole('list', { name: 'Danh sách loại phòng' })).getByText('Deluxe Ocean')).toBeDefined();
    expect(screen.getByRole('form', { name: 'Thông tin loại phòng' })).toBeDefined();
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

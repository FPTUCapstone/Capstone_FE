import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthStorage } from '@/features/auth/session/authSession';

import { StayCatalog, StayDetail, StayRequestList } from '../TravelerStays';
import { ProviderStays } from '../ProviderStays';
import * as stayApi from '../stayApi';

const sessionMock = vi.hoisted(() => ({
  status: 'authenticated' as 'authenticated' | 'unauthenticated' | 'restoring',
  context: {
    userId: 10,
    role: 'Traveler',
    fullName: 'Trần Ngọc Mai',
    email: 'mai.tran@tripmate.vn',
    accessToken: 'token-123',
  } as null | {
    userId: number;
    role: string;
    fullName: string;
    email: string;
    accessToken: string;
  },
}));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => sessionMock,
}));

const OPEN_HOTEL: stayApi.StayFacility = {
  poiId: 367,
  name: 'Phố Cổ Riverside Homestay',
  address: '188 Cửa Đại, Hội An',
  latitude: 15.8801,
  longitude: 108.338,
  description: 'Homestay ven sông Thu Bồn.',
  published: true,
  acceptingRequests: true,
};

const CLOSED_HOTEL: stayApi.StayFacility = {
  poiId: 377,
  name: 'Khách sạn Cố Đô Huế',
  address: '24 Lê Lợi, Huế',
  latitude: 16.4637,
  longitude: 107.5909,
  description: 'Tạm đóng nhận yêu cầu.',
  published: true,
  acceptingRequests: false,
};

describe('Stays UC-31 Coastal Heritage UI flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionMock.status = 'authenticated';
    sessionMock.context = {
      userId: 10,
      role: 'Traveler',
      fullName: 'Trần Ngọc Mai',
      email: 'mai.tran@tripmate.vn',
      accessToken: 'token-123',
    };
    AuthStorage.accept({
      ...sessionMock.context,
      status: 'Active',
      accessTokenExpiresAtUtc: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    }, false);
  });

  afterEach(() => {
    cleanup();
    AuthStorage.clear();
  });

  it('renders catalog with open/closed status badges and separate start-point links', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([OPEN_HOTEL, CLOSED_HOTEL]);

    render(<StayCatalog itineraryId={1} />);

    expect(await screen.findByText('Phố Cổ Riverside Homestay')).toBeDefined();
    expect(screen.getByText('Khách sạn Cố Đô Huế')).toBeDefined();
    expect(screen.getAllByText('Chưa mở nhận yêu cầu').length).toBeGreaterThan(0);

    const startLinks = screen.getAllByRole('link', { name: /Dùng làm điểm xuất phát/i });
    expect(startLinks[0].getAttribute('href')).toBe('/plan?stayPoiId=367');
  });

  it('submits simplified stay inquiry on Web with mandatory direct-exchange notice', async () => {
    const spy = vi
      .spyOn(stayApi, 'stayRequest')
      .mockResolvedValueOnce(OPEN_HOTEL)
      .mockResolvedValueOnce({
        id: 148,
        poiId: 367,
        facilityName: OPEN_HOTEL.name,
        itineraryId: 1,
        arrival: '2030-01-06',
        departure: '2030-01-08',
        guests: 4,
        contactName: 'Trần Ngọc Mai',
        contact: '0905678234',
        note: null,
        status: 'Sent',
        reply: null,
      });

    render(<StayDetail poiId={367} itineraryId={1} />);

    expect(await screen.findByRole('heading', { name: OPEN_HOTEL.name })).toBeDefined();
    expect(screen.getByText(stayApi.STAY_DIRECT_EXCHANGE_NOTICE)).toBeDefined();

    fireEvent.change(screen.getByLabelText(/Ngày nhận dự kiến/i), { target: { value: '2030-01-06' } });
    fireEvent.change(screen.getByLabelText(/Ngày trả dự kiến/i), { target: { value: '2030-01-08' } });
    fireEvent.change(screen.getByLabelText(/Số khách/i), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu lưu trú/i }));

    expect(await screen.findByText(/Yêu cầu #148/i)).toBeDefined();
    expect(screen.getByText('Đã gửi')).toBeDefined();
    expect(spy).toHaveBeenCalledWith(
      '/traveler/stay-inquiries',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('shows Cơ sở đã phản hồi and Dùng làm điểm xuất phát on Traveler request list', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([
      {
        id: 148,
        poiId: 367,
        facilityName: OPEN_HOTEL.name,
        itineraryId: 1,
        arrival: '2026-11-27',
        departure: '2026-12-01',
        guests: 4,
        contactName: 'Trần Ngọc Mai',
        contact: 'mai.tran@tripmate.vn',
        note: null,
        status: 'Replied',
        reply: 'Cơ sở hiện còn phòng, vui lòng gọi lễ tân để chốt.',
        canUseStartPoint: true,
      },
    ]);

    render(<StayRequestList />);

    expect(await screen.findByText('Phố Cổ Riverside Homestay')).toBeDefined();
    expect(screen.getAllByText('Cơ sở đã phản hồi').length).toBeGreaterThan(0);
    expect(screen.getByText(/vui lòng gọi lễ tân để chốt/i)).toBeDefined();
    expect(screen.getByRole('link', { name: /Dùng làm điểm xuất phát/i }).getAttribute('href')).toBe(
      '/plan?stayPoiId=367',
    );
    expect(screen.getByRole('link', { name: /Quay lại chi tiết lịch trình/i }).getAttribute('href')).toBe(
      '/itinerary/1',
    );
  });

  it('lets Hotel Operator send reply or decline from unified panel tabs and switch to listing tab', async () => {
    const spy = vi.spyOn(stayApi, 'stayRequest').mockImplementation(async (path, init) => {
      if (path === '/api/provider/stays/listings') return [OPEN_HOTEL];
      if (path === '/api/provider/commercial-services/manage') return [];
      if (path === '/api/provider/stays/inquiries') {
        return [
          {
            id: 148,
            poiId: 367,
            facilityName: OPEN_HOTEL.name,
            itineraryId: 1,
            arrival: '2026-11-27',
            departure: '2026-12-01',
            guests: 4,
            contactName: 'Trần Ngọc Mai',
            contact: '0905678234',
            note: 'Nhờ tư vấn phòng',
            status: 'Sent',
            reply: null,
          },
        ];
      }
      if (path === '/api/provider/stays/inquiries/148/reply' && init?.method === 'POST') {
        return {
          id: 148,
          poiId: 367,
          facilityName: OPEN_HOTEL.name,
          itineraryId: 1,
          arrival: '2026-11-27',
          departure: '2026-12-01',
          guests: 4,
          contactName: 'Trần Ngọc Mai',
          contact: '0905678234',
          note: 'Nhờ tư vấn phòng',
          status: 'Replied',
          reply: 'Cơ sở còn phòng 27/11–01/12.',
        };
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    render(<ProviderStays />);

    expect(await screen.findByText('Đối tác lưu trú')).toBeDefined();
    expect(await screen.findByText('Trần Ngọc Mai')).toBeDefined();

    fireEvent.click(screen.getByRole('tab', { name: 'Nhắn tư vấn' }));
    fireEvent.change(screen.getByLabelText(/Nội dung tư vấn cho khách/i), {
      target: { value: 'Cơ sở còn phòng 27/11–01/12.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi phản hồi/i }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        '/api/provider/stays/inquiries/148/reply',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ reply: 'Cơ sở còn phòng 27/11–01/12.', declined: false }),
        }),
      );
    });

    fireEvent.click(screen.getByRole('tab', { name: /Hồ sơ cơ sở lưu trú/i }));
    expect(await screen.findByText('Đã được nhân viên xác minh')).toBeDefined();
  });

  it('supports stay quick-night chips, guest stepper, quick note tags, Maps link, and inline errors on StayDetail', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce({
      ...OPEN_HOTEL,
      address: '188 Cửa Đại, Hội An, Quảng Nam 560000, Việt Nam',
    });

    render(<StayDetail poiId={367} />);

    expect(await screen.findByText('188 Cửa Đại, Hội An, Quảng Nam, Việt Nam')).toBeDefined();
    expect(screen.queryByText(/560000/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Mở Google Maps' }).getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=15.8801,108.338',
    );

    const arrivalInput = screen.getByLabelText(/Ngày nhận dự kiến/i) as HTMLInputElement;
    const departureInput = screen.getByLabelText(/Ngày trả dự kiến/i) as HTMLInputElement;
    fireEvent.change(arrivalInput, { target: { value: '2030-06-10' } });
    fireEvent.click(screen.getByRole('button', { name: '3 đêm' }));
    expect(departureInput.value).toBe('2030-06-13');

    fireEvent.click(screen.getByRole('button', { name: 'Tăng lượng khách' }));
    expect((screen.getByLabelText(/Số khách/i) as HTMLInputElement).value).toBe('3');

    const earlyChip = screen.getByRole('button', { name: /Nhận phòng sớm/ });
    const noteInput = screen.getByLabelText(/Ghi chú tùy chọn/i) as HTMLTextAreaElement;
    fireEvent.click(earlyChip);
    expect(noteInput.value).toContain('Nhận phòng sớm');
    fireEvent.click(earlyChip);
    expect(noteInput.value).not.toContain('Nhận phòng sớm');

    // Invalid contact triggers error inside the form itself
    fireEvent.change(screen.getByLabelText(/Email hoặc số điện thoại/i), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu lưu trú/i }));
    const form = screen.getByRole('button', { name: /Gửi yêu cầu lưu trú/i }).closest('form')!;
    expect(form.querySelector('[role="alert"]')?.textContent).toContain('email hoặc số điện thoại hợp lệ');
  });
});

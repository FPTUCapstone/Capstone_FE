import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/services/PaymentPolicyPanel', () => ({ PaymentPolicyPanel: ({ serviceId }: { serviceId: number }) => <div>Chính sách phòng {serviceId}</div> }));
import { HotelRoomsManager, type HotelRoom } from '../components/services/HotelRoomsManager';

const pois = [{ poiId: 367, name: 'Phố Cổ Riverside', address: null, category: 'Hotel', primaryImageUrl: null }];
const room = (over: Partial<HotelRoom> = {}): HotelRoom => ({
  id: 5, poiId: 367, poiName: 'Phố Cổ Riverside', name: 'Deluxe Ocean', category: 'Hotel', description: 'Hướng biển', priceAmount: 1200000, currencyCode: 'VND',
  priceUnit: 'PerNight', priceIncludesTax: true, capacity: 4, availabilityStatus: 'Available', cancellationPolicySummary: 'Hủy miễn phí trước 48 giờ',
  attributes: { roomType: 'Deluxe', beds: 2 }, ...over,
});
let calls: Array<{ url: string; method: string; body: Record<string, unknown> | undefined }>;
let reply: { status?: number; body: unknown };
beforeEach(() => {
  calls = []; reply = { status: 201, body: room({ id: 9, name: 'Suite' }) };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    return Response.json(reply.body, { status: reply.status ?? 200 });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const set = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: /Tạo loại phòng|Lưu loại phòng/ }));

describe('HotelRoomsManager (TM-231, hotel rooms)', () => {
  it('configures per-room security independently from prepayment and validates grace', async () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[]} />);
    set(/Tên loại phòng/, 'Suite'); set(/Giá mỗi đêm/, '400000'); set(/Số phòng/, '4');
    set(/Bảo đảm hoàn lại mỗi phòng/, '300000');
    set(/Phí mỗi giờ/, '50000'); set(/Miễn phí \(phút/, '1441'); set(/Mức trần/, '150000');
    submit();
    expect(calls).toHaveLength(0);
    set(/Miễn phí \(phút/, '15'); submit();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ refundableDepositAmount: 300000, attributes: {
      hotelSecurityEnabled: true, lateFeePerHour: 50000, lateGraceMinutes: 15, lateFeeCap: 150000,
    } });
  });

  it('shows an empty state and the form when there is no room yet', () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[]} />);
    expect(screen.getByText('Chưa có loại phòng nào')).toBeDefined();
    expect(screen.getByRole('form', { name: 'Thông tin loại phòng' })).toBeDefined();
  });

  it('lists rooms with the nightly price, the room count and availability', () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[room(), room({ id: 6, name: 'Suite', availabilityStatus: 'Unavailable', capacity: 1, priceAmount: 900000 })]} />);
    const list = within(screen.getByRole('list', { name: 'Danh sách loại phòng' }));
    expect(list.getByText('Deluxe Ocean')).toBeDefined();
    expect(list.getByText(/1\.200\.000 ₫ \/ đêm/)).toBeDefined();
    expect(list.getByText(/4 phòng/)).toBeDefined();
    expect(list.getByText('Tạm ngưng bán')).toBeDefined();
  });

  it('creates a room priced per night with a room count, and lists it', async () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[]} />);
    set(/Tên loại phòng/, ' Suite ');
    set(/Giá mỗi đêm/, '2500000');
    set(/Số phòng/, '3');
    set(/Hạng phòng/, 'Suite');
    set(/Số giường/, '2');
    submit();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].url).toBe('/api/provider/commercial-services');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body).toEqual({
      poiId: 367, name: 'Suite', description: null, priceAmount: 2500000, priceUnit: 'PerNight', capacity: 3, availabilityStatus: 'Available',
      priceIncludesTax: false, refundableDepositAmount: null, coverImageUrl: null, fulfilmentLocationLabel: null, pickupOrArrivalInstructions: null,
      cancellationPolicySummary: null, attributes: { roomType: 'Suite', beds: 2 },
    });
    expect(await screen.findByText(/Đã tạo loại phòng/)).toBeDefined();
    expect(within(screen.getByRole('list', { name: 'Danh sách loại phòng' })).getByText('Suite')).toBeDefined();
  });

  it.each([
    ['no name', { name: '', price: '1000000', rooms: '2' }],
    ['no price', { name: 'A', price: '', rooms: '2' }],
    ['a zero price', { name: 'A', price: '0', rooms: '2' }],
    ['a negative price', { name: 'A', price: '-1', rooms: '2' }],
    ['a decimal price', { name: 'A', price: '1200000.5', rooms: '2' }],
    ['a price over the maximum', { name: 'A', price: '1000000000', rooms: '2' }],
    ['no room count', { name: 'A', price: '1000000', rooms: '' }],
    ['zero rooms', { name: 'A', price: '1000000', rooms: '0' }],
    ['more than 10,000 rooms', { name: 'A', price: '1000000', rooms: '10001' }],
    ['a fractional room count', { name: 'A', price: '1000000', rooms: '2.5' }],
  ])('blocks a room with %s before calling the server', (_name, values) => {
    render(<HotelRoomsManager pois={pois} initialRooms={[]} />);
    set(/Tên loại phòng/, values.name); set(/Giá mỗi đêm/, values.price); set(/Số phòng/, values.rooms);
    submit();
    expect(screen.getByRole('alert')).toBeDefined();
    expect(calls).toHaveLength(0);
  });

  it('edits a room with PUT, shows its payment policy and has no photo upload', async () => {
    reply = { status: 200, body: room({ name: 'Deluxe Ocean 2', capacity: 6 }) };
    render(<HotelRoomsManager pois={pois} initialRooms={[room()]} />);
    expect(screen.queryByText(/Chính sách phòng/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa Deluxe Ocean/ }));
    expect(screen.getByText('Chính sách phòng 5')).toBeDefined();
    expect((screen.getByLabelText(/Tên loại phòng/) as HTMLInputElement).value).toBe('Deluxe Ocean');
    expect((screen.getByLabelText(/Giá mỗi đêm/) as HTMLInputElement).value).toBe('1.200.000');
    expect((screen.getByLabelText(/Số phòng/) as HTMLInputElement).value).toBe('4');
    expect(screen.queryByLabelText(/ảnh/i)).toBeNull();
    set(/Tên loại phòng/, 'Deluxe Ocean 2'); set(/Số phòng/, '6');
    submit();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].url).toBe('/api/provider/commercial-services/5');
    expect(calls[0].method).toBe('PUT');
    expect(calls[0].body).toMatchObject({ name: 'Deluxe Ocean 2', capacity: 6, priceUnit: 'PerNight', cancellationPolicySummary: 'Hủy miễn phí trước 48 giờ' });
    expect(await screen.findByText(/Đã cập nhật loại phòng/)).toBeDefined();
  });

  it('preserves arrival information and photo when enabling security and late checkout', async () => {
    const venue = { fulfilmentLocationLabel: 'Quầy A', pickupOrArrivalInstructions: 'Xuất trình mã', coverImageUrl: 'https://example.test/room.jpg' };
    render(<HotelRoomsManager pois={pois} initialRooms={[room(venue)]} />);
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa Deluxe Ocean/ }));
    set(/Bảo đảm hoàn lại/, '350000');
    set(/Phí mỗi giờ/, '60000');
    submit();
    await waitFor(() => expect(calls[0].body).toMatchObject({
      ...venue, refundableDepositAmount: 350000,
      attributes: { hotelSecurityEnabled: true, lateFeePerHour: 60000, beds: 2 },
    }));
  });

  it('can switch a room to unavailable', async () => {
    reply = { status: 200, body: room({ availabilityStatus: 'Unavailable' }) };
    render(<HotelRoomsManager pois={pois} initialRooms={[room()]} />);
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa Deluxe Ocean/ }));
    set(/Trạng thái bán/, 'Unavailable');
    submit();
    await waitFor(() => expect(calls[0].body).toMatchObject({ availabilityStatus: 'Unavailable' }));
  });

  it('shows the server message when saving fails and keeps the form', async () => {
    reply = { status: 400, body: { title: 'Số phòng của loại phòng là bắt buộc.' } };
    render(<HotelRoomsManager pois={pois} initialRooms={[]} />);
    set(/Tên loại phòng/, 'A'); set(/Giá mỗi đêm/, '1000000'); set(/Số phòng/, '2');
    submit();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Số phòng của loại phòng là bắt buộc/);
    expect((screen.getByLabelText(/Tên loại phòng/) as HTMLInputElement).value).toBe('A');
  });

  it('asks the provider to link a facility first when none is linked', () => {
    render(<HotelRoomsManager pois={[]} initialRooms={[]} />);
    expect(screen.getByText(/chưa có cơ sở lưu trú liên kết/i)).toBeDefined();
    expect((screen.getByRole('button', { name: 'Tạo loại phòng' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the owning hotel on each card, filters by facility with room counts, and handles an empty facility', () => {
    const multiPois = [
      { poiId: 101, name: 'A25 Hotel - Đà Nẵng' },
      { poiId: 202, name: 'Vinpearl Resort Nam Hội An' },
      { poiId: 303, name: 'Sala Danang Beach Hotel' },
    ];
    const rooms = [
      room({ id: 1, poiId: 101, poiName: 'A25 Hotel - Đà Nẵng', name: 'Phòng Standard Giường Đôi' }),
      room({ id: 2, poiId: 101, poiName: null, name: 'Phòng Deluxe Hướng Sông Hàn' }),
      room({ id: 3, poiId: 202, poiName: 'Vinpearl Resort Nam Hội An', name: 'Villa 3 Phòng Ngủ Hồ Bơi Riêng' }),
    ];

    render(<HotelRoomsManager pois={multiPois} initialRooms={rooms} />);

    const list = within(screen.getByRole('list', { name: 'Danh sách loại phòng' }));
    expect(list.getAllByText('A25 Hotel - Đà Nẵng')).toHaveLength(2);
    expect(list.getByText('Vinpearl Resort Nam Hội An')).toBeDefined();

    const filter = screen.getByLabelText('Lọc theo cơ sở lưu trú') as HTMLSelectElement;
    expect(within(filter).getByRole('option', { name: 'Tất cả cơ sở (3)' })).toBeDefined();
    expect(within(filter).getByRole('option', { name: 'A25 Hotel - Đà Nẵng (2)' })).toBeDefined();
    expect(within(filter).getByRole('option', { name: 'Vinpearl Resort Nam Hội An (1)' })).toBeDefined();
    expect(within(filter).getByRole('option', { name: 'Sala Danang Beach Hotel (0)' })).toBeDefined();

    fireEvent.change(filter, { target: { value: '101' } });
    const filteredList = within(screen.getByRole('list', { name: 'Danh sách loại phòng' }));
    expect(filteredList.getByText('Phòng Standard Giường Đôi')).toBeDefined();
    expect(filteredList.getByText('Phòng Deluxe Hướng Sông Hàn')).toBeDefined();
    expect(filteredList.queryByText('Villa 3 Phòng Ngủ Hồ Bơi Riêng')).toBeNull();

    // Pre-selects the filtered facility in the create form.
    expect((screen.getByLabelText('Cơ sở lưu trú') as HTMLSelectElement).value).toBe('101');

    // Empty state for a facility that has no rooms yet.
    fireEvent.change(filter, { target: { value: '303' } });
    expect(screen.getByText('Cơ sở này chưa có loại phòng nào')).toBeDefined();
    expect(screen.queryByRole('list', { name: 'Danh sách loại phòng' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả cơ sở' }));
    expect(within(screen.getByRole('list', { name: 'Danh sách loại phòng' })).getAllByRole('listitem')).toHaveLength(3);
  });

  it('hides the facility filter when the provider manages only one facility', () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[room()]} />);
    expect(screen.queryByLabelText('Lọc theo cơ sở lưu trú')).toBeNull();
  });

  it('searches rooms by room name or facility name and clears filters cleanly', () => {
    const multiPois = [
      { poiId: 101, name: 'A25 Hotel - Đà Nẵng' },
      { poiId: 202, name: 'Vinpearl Resort Nam Hội An' },
    ];
    const rooms = [
      room({ id: 1, poiId: 101, poiName: 'A25 Hotel - Đà Nẵng', name: 'Phòng Standard Giường Đôi' }),
      room({ id: 2, poiId: 202, poiName: 'Vinpearl Resort Nam Hội An', name: 'Villa Hồ Bơi Riêng' }),
    ];

    render(<HotelRoomsManager pois={multiPois} initialRooms={rooms} />);

    fireEvent.change(screen.getByLabelText('Tìm kiếm loại phòng'), { target: { value: 'da nang' } });
    const daNangList = within(screen.getByRole('list', { name: 'Danh sách loại phòng' }));
    expect(daNangList.getByText('Phòng Standard Giường Đôi')).toBeDefined();
    expect(daNangList.queryByText('Villa Hồ Bơi Riêng')).toBeNull();

    fireEvent.change(screen.getByLabelText('Tìm kiếm loại phòng'), { target: { value: 'vinpearl' } });
    const list = within(screen.getByRole('list', { name: 'Danh sách loại phòng' }));
    expect(list.getByText('Villa Hồ Bơi Riêng')).toBeDefined();
    expect(list.queryByText('Phòng Standard Giường Đôi')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(within(screen.getByRole('list', { name: 'Danh sách loại phòng' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('keeps a newly created room visible when created for a facility outside the active filter', async () => {
    const multiPois = [
      { poiId: 101, name: 'A25 Hotel - Đà Nẵng' },
      { poiId: 202, name: 'Vinpearl Resort Nam Hội An' },
    ];
    reply = {
      status: 201,
      body: room({ id: 99, poiId: 202, poiName: 'Vinpearl Resort Nam Hội An', name: 'Ocean Villa' }),
    };

    render(
      <HotelRoomsManager
        pois={multiPois}
        initialRooms={[room({ id: 1, poiId: 101, poiName: 'A25 Hotel - Đà Nẵng', name: 'Standard Room' })]}
      />,
    );

    fireEvent.change(screen.getByLabelText('Lọc theo cơ sở lưu trú'), { target: { value: '101' } });
    fireEvent.change(screen.getByLabelText('Cơ sở lưu trú'), { target: { value: '202' } });
    set(/Tên loại phòng/, 'Ocean Villa');
    set(/Giá mỗi đêm/, '5000000');
    set(/Số phòng/, '2');
    submit();

    await waitFor(() => expect(calls).toHaveLength(1));
    expect((screen.getByLabelText('Lọc theo cơ sở lưu trú') as HTMLSelectElement).value).toBe('202');
    expect(within(screen.getByRole('list', { name: 'Danh sách loại phòng' })).getByText('Ocean Villa')).toBeDefined();
  });

  it('explains where to configure payment policy in create mode and shows active editing state', () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[room()]} />);

    expect(screen.getByRole('heading', { name: 'Tạo loại phòng mới' })).toBeDefined();
    expect(screen.getByText(/Chính sách thanh toán.*Chỉnh sửa/i)).toBeDefined();
    expect(screen.queryByText(/Chính sách phòng/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa Deluxe Ocean/ }));
    expect(screen.getByRole('heading', { name: /Chỉnh sửa loại phòng/ })).toBeDefined();
    expect(screen.getByText('Chính sách phòng 5')).toBeDefined();
  });

  it('formats and submits full VND values across nightly price, security deposit, and late fees', async () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[room({
      priceAmount: 5800000,
      refundableDepositAmount: 1500000,
      attributes: { roomType: 'Suite', beds: 1, hotelSecurityEnabled: true, lateFeePerHour: 400000, lateGraceMinutes: 30, lateFeeCap: 1600000 },
    })]} />);
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa Deluxe Ocean/ }));
    expect((screen.getByLabelText(/Giá mỗi đêm/) as HTMLInputElement).value).toBe('5.800.000');
    expect((screen.getByLabelText(/Bảo đảm hoàn lại mỗi phòng/) as HTMLInputElement).value).toBe('1.500.000');
    expect((screen.getByLabelText(/Phí mỗi giờ/) as HTMLInputElement).value).toBe('400.000');
    expect((screen.getByLabelText(/Mức trần/) as HTMLInputElement).value).toBe('1.600.000');

    set(/Giá mỗi đêm/, '6.250.500');
    set(/Bảo đảm hoàn lại mỗi phòng/, '1,750,000');
    set(/Phí mỗi giờ/, '450.000 ₫');
    set(/Mức trần/, '1.800.000');
    submit();

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({
      priceAmount: 6250500,
      refundableDepositAmount: 1750000,
      attributes: { hotelSecurityEnabled: true, lateFeePerHour: 450000, lateGraceMinutes: 30, lateFeeCap: 1800000 },
    });
  });

  it('blocks a late-fee cap lower than the hourly late fee before calling the server', () => {
    render(<HotelRoomsManager pois={pois} initialRooms={[]} />);
    set(/Tên loại phòng/, 'Suite');
    set(/Giá mỗi đêm/, '5.800.000');
    set(/Số phòng/, '2');
    set(/Phí mỗi giờ/, '400.000');
    set(/Mức trần/, '200.000');
    submit();
    expect(screen.getByRole('alert').textContent).toMatch(/Mức trần phải lớn hơn hoặc bằng phí mỗi giờ/i);
    expect(calls).toHaveLength(0);
  });
});

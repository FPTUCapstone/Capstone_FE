import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BookingInvoiceDto } from '../types/invoice';
import { InvoiceApiError } from '../types/invoice';
import { BookingInvoiceView } from './BookingInvoiceView';

const mockGetBookingInvoice = vi.fn();
const mockDownloadBookingInvoicePdf = vi.fn();
const mockResendBookingInvoiceEmail = vi.fn();

vi.mock('../services/invoiceApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/invoiceApi')>();
  return {
    ...actual,
    getBookingInvoice: (...args: unknown[]) => mockGetBookingInvoice(...args),
    downloadBookingInvoicePdf: (...args: unknown[]) => mockDownloadBookingInvoicePdf(...args),
    resendBookingInvoiceEmail: (...args: unknown[]) => mockResendBookingInvoiceEmail(...args),
  };
});

const sampleInvoice: BookingInvoiceDto = {
  invoiceNumber: 'INV-BK-20261207-00001',
  bookingId: 42,
  bookingCode: 'BK-20261207-00001',
  bookingStatus: 'Confirmed',
  paymentStatus: 'Paid',
  invoiceStatus: 'Paid',
  issuedAtUtc: '2026-12-07T08:00:00Z',
  bookedAtUtc: '2026-12-07T07:45:00Z',
  currency: 'VND',
  subtotalAmount: 3500000,
  discountAmount: 500000,
  voucherCode: 'WINTER500',
  voucherName: 'Ưu đãi mùa đông',
  totalAmount: 3000000,
  paidAmount: 3000000,
  remainingAmount: 0,
  refundedAmount: 0,
  seller: {
    companyName: 'Công ty Du lịch Biển Xanh',
    taxCode: '0401234567',
    businessLicenseNo: '48-123/2025/TCDL-GP',
    contactAddress: '123 Bạch Đằng, Đà Nẵng',
    contactPhone: '02363888999',
    contactEmail: 'billing@bienxanh.vn',
    platformName: 'TripMate',
  },
  buyer: {
    fullName: 'Nguyễn Văn An',
    email: 'an.nguyen@test.local',
    phoneNumber: '0901234567',
  },
  tour: {
    tourId: 10,
    title: 'Tour Đà Nẵng - Hội An 3N2Đ',
    destinationSummary: 'Đà Nẵng, Hội An',
    durationDays: 3,
    departureStartAtUtc: '2026-12-20T01:00:00Z',
    departureEndAtUtc: '2026-12-22T10:00:00Z',
    meetingPoint: 'Sân bay Đà Nẵng',
    ticketCode: 'TK-000042',
    participantCount: 2,
  },
  lineItems: [
    {
      description: 'Vé người lớn',
      participantType: 'Adult',
      quantity: 1,
      unitPrice: 2000000,
      lineTotal: 2000000,
    },
    {
      description: 'Vé trẻ em',
      participantType: 'Child',
      quantity: 1,
      unitPrice: 1500000,
      lineTotal: 1500000,
    },
  ],
  transactions: [
    {
      paymentId: 77,
      receiptNumber: 'RCP-900001',
      orderCode: 900001,
      gateway: 'PayOS',
      gatewayTransactionRef: 'FT263410001',
      amount: 3000000,
      currency: 'VND',
      paidAtUtc: '2026-12-07T08:00:00Z',
      paymentStage: 'Full',
    },
  ],
};

describe('BookingInvoiceView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders invoice details, downloads PDF via API, and resends email', async () => {
    mockGetBookingInvoice.mockResolvedValue(sampleInvoice);
    mockDownloadBookingInvoicePdf.mockResolvedValue({
      blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
      fileName: 'TripMate-Invoice-INV-BK-20261207-00001.pdf',
    });
    mockResendBookingInvoiceEmail.mockResolvedValue({
      invoiceNumber: sampleInvoice.invoiceNumber,
      recipientEmail: 'an.nguyen@test.local',
      sentAtUtc: '2026-12-07T08:05:00Z',
      deliveryStatus: 'Delivered',
    });

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-invoice');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    render(<BookingInvoiceView bookingId="42" returnPath="/bookings/42/invoice" />);

    expect(await screen.findByText('INV-BK-20261207-00001')).toBeTruthy();
    expect(screen.getByText('Tour Đà Nẵng - Hội An 3N2Đ')).toBeTruthy();
    expect(screen.getByText('Công ty Du lịch Biển Xanh')).toBeTruthy();
    expect(screen.getByText('RCP-900001')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Tải PDF hoá đơn/i }));
    await waitFor(() => {
      expect(mockDownloadBookingInvoicePdf).toHaveBeenCalledWith(
        '42',
        'TripMate-Invoice-INV-BK-20261207-00001.pdf',
      );
    });
    expect(createUrlSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Gửi lại qua email/i }));
    await waitFor(() => {
      expect(mockResendBookingInvoiceEmail).toHaveBeenCalledWith('42');
    });
    expect(
      await screen.findByText(/Đã gửi hoá đơn INV-BK-20261207-00001 \(kèm tệp PDF\) đến an\.nguyen@test\.local/i),
    ).toBeTruthy();

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
  });

  it('surfaces inline error instead of navigating away when PDF download fails', async () => {
    mockGetBookingInvoice.mockResolvedValue(sampleInvoice);
    mockDownloadBookingInvoicePdf.mockRejectedValue(
      new InvoiceApiError('Vui lòng đăng nhập lại để tiếp tục.', 401, 'UNAUTHENTICATED'),
    );

    render(<BookingInvoiceView bookingId="42" returnPath="/bookings/42/invoice" />);
    expect(await screen.findByText('INV-BK-20261207-00001')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Tải PDF hoá đơn/i }));
    expect(await screen.findByText(/Vui lòng đăng nhập lại để tiếp tục/i)).toBeTruthy();
  });

  it('displays error message when invoice is not available yet', async () => {
    mockGetBookingInvoice.mockRejectedValue(
      new InvoiceApiError(
        'Hoá đơn chỉ khả dụng sau khi đơn đặt tour có giao dịch thanh toán thành công.',
        409,
        'invoice.not_available',
      ),
    );

    render(<BookingInvoiceView bookingId="42" returnPath="/bookings/42/invoice" />);

    expect(await screen.findByText('Không thể hiển thị hoá đơn')).toBeTruthy();
    expect(
      screen.getByText(/Hoá đơn chỉ khả dụng sau khi đơn đặt tour có giao dịch thanh toán thành công/i),
    ).toBeTruthy();
  });
});

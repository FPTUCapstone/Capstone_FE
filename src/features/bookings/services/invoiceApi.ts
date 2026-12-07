import type { BookingInvoiceDto, ResendBookingInvoiceEmailDto } from '../types/invoice';
import { InvoiceApiError } from '../types/invoice';

export { InvoiceApiError };

export const INVOICE_ERROR_MESSAGES: Record<string, string> = {
  'invoice.unauthorized': 'Vui lòng đăng nhập lại để xem hoá đơn.',
  'invoice.forbidden': 'Bạn không có quyền truy cập hoá đơn này.',
  'invoice.not_found': 'Không tìm thấy đơn đặt tour hoặc hoá đơn tương ứng.',
  'invoice.not_available': 'Hoá đơn chỉ khả dụng sau khi đơn đặt tour có giao dịch thanh toán thành công.',
  'invoice.recipient_email_missing': 'Tài khoản của bạn chưa có địa chỉ email để nhận hoá đơn.',
  'invoice.email_cooldown': 'Bạn vừa gửi email hoá đơn. Vui lòng thử lại sau ít phút.',
  'invoice.email_delivery_failed': 'Không thể gửi email hoá đơn lúc này. Vui lòng thử lại sau hoặc tải tệp PDF.',
  UNAUTHENTICATED: 'Vui lòng đăng nhập lại để tiếp tục.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function requestInvoiceJson(path: string, options?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options?.headers ?? {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new InvoiceApiError('Không thể kết nối máy chủ dịch vụ hoá đơn.', 0);
  }

  const contentType = response.headers.get('content-type') ?? '';
  const body: unknown =
    contentType.includes('application/json') || contentType.includes('problem+json')
      ? await response.json().catch(() => null)
      : null;

  if (!response.ok) {
    const errCode = isRecord(body) && typeof body.errorCode === 'string' ? body.errorCode : '';
    const retryAfter =
      isRecord(body) && typeof body.retryAfterSeconds === 'number'
        ? body.retryAfterSeconds
        : undefined;
    const message =
      errCode === 'invoice.email_cooldown' && retryAfter
        ? `Vui lòng đợi ${retryAfter} giây trước khi gửi lại email hoá đơn.`
        : (INVOICE_ERROR_MESSAGES[errCode] ?? 'Không thể tải báo cáo hoá đơn từ hệ thống.');
    throw new InvoiceApiError(message, response.status, errCode || undefined, retryAfter);
  }

  return body;
}

export async function getBookingInvoice(
  bookingId: string | number,
  options?: { signal?: AbortSignal },
): Promise<BookingInvoiceDto> {
  const raw = await requestInvoiceJson(
    `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/invoice`,
    { method: 'GET', signal: options?.signal },
  );

  if (!isRecord(raw) || typeof raw.invoiceNumber !== 'string') {
    throw new InvoiceApiError('Dữ liệu hoá đơn trả về không hợp lệ.', 502);
  }

  return raw as unknown as BookingInvoiceDto;
}

export function getBookingInvoicePdfUrl(bookingId: string | number): string {
  return `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/invoice/pdf`;
}

function parseContentDispositionFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;\r\n]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const plainMatch = /filename\s*=\s*"?([^";\r\n]+)"?/i.exec(header);
  return plainMatch?.[1]?.trim() || fallback;
}

export async function downloadBookingInvoicePdf(
  bookingId: string | number,
  fallbackFileName: string,
  options?: { signal?: AbortSignal },
): Promise<{ blob: Blob; fileName: string }> {
  let response: Response;
  try {
    response = await fetch(getBookingInvoicePdfUrl(bookingId), {
      method: 'GET',
      headers: { Accept: 'application/pdf' },
      signal: options?.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new InvoiceApiError('Không thể kết nối máy chủ để tải tệp PDF hoá đơn.', 0);
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const body: unknown =
      contentType.includes('application/json') || contentType.includes('problem+json')
        ? await response.json().catch(() => null)
        : null;
    const errCode = isRecord(body) && typeof body.errorCode === 'string' ? body.errorCode : '';
    const message =
      INVOICE_ERROR_MESSAGES[errCode] ?? 'Không thể tải tệp PDF hoá đơn lúc này.';
    throw new InvoiceApiError(message, response.status, errCode || undefined);
  }

  const blob = await response.blob();
  const fileName = parseContentDispositionFilename(
    response.headers.get('content-disposition'),
    fallbackFileName,
  );
  return { blob, fileName };
}

export async function resendBookingInvoiceEmail(
  bookingId: string | number,
  options?: { signal?: AbortSignal },
): Promise<ResendBookingInvoiceEmailDto> {
  const raw = await requestInvoiceJson(
    `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/invoice/email`,
    { method: 'POST', signal: options?.signal },
  );

  if (!isRecord(raw) || typeof raw.invoiceNumber !== 'string') {
    throw new InvoiceApiError('Phản hồi gửi email hoá đơn không hợp lệ.', 502);
  }

  return raw as unknown as ResendBookingInvoiceEmailDto;
}

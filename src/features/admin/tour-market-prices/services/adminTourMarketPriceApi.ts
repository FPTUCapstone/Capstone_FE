import type {
  AdminTourMarketPriceReferenceDto,
  AdminTourMarketPricesDto,
  PagedAdminTourMarketPriceListDto,
  UpsertTourMarketPriceInput,
} from '../types';

export class AdminMarketPriceApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'AdminMarketPriceApiError';
  }
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as Record<string, unknown>;
    if (typeof body.detail === 'string' && body.detail.trim()) return body.detail;
    if (typeof body.title === 'string' && body.title.trim()) return body.title;
  } catch {
    /* ignore */
  }
  return fallback;
}

export async function listAdminTourMarketPrices(
  params: { keyword?: string; onlyMissing?: boolean; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<PagedAdminTourMarketPriceListDto> {
  const query = new URLSearchParams();
  if (params.keyword?.trim()) query.set('keyword', params.keyword.trim());
  if (params.onlyMissing) query.set('onlyMissing', 'true');
  if (params.page && params.page > 1) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));

  const qs = query.toString();
  const response = await fetch(`/api/admin/tours/market-prices${qs ? `?${qs}` : ''}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new AdminMarketPriceApiError(
      await readErrorMessage(response, 'Không thể tải danh sách tour đối chiếu giá.'),
      response.status,
    );
  }
  return (await response.json()) as PagedAdminTourMarketPriceListDto;
}

export async function getAdminTourMarketPrices(
  tourId: string,
  signal?: AbortSignal,
): Promise<AdminTourMarketPricesDto> {
  const response = await fetch(`/api/admin/tours/${encodeURIComponent(tourId)}/market-prices`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new AdminMarketPriceApiError(
      await readErrorMessage(response, 'Không thể tải chi tiết giá tham chiếu của tour.'),
      response.status,
    );
  }
  return (await response.json()) as AdminTourMarketPricesDto;
}

export async function createAdminTourMarketPrice(
  tourId: string,
  input: UpsertTourMarketPriceInput,
): Promise<AdminTourMarketPriceReferenceDto> {
  const response = await fetch(`/api/admin/tours/${encodeURIComponent(tourId)}/market-prices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new AdminMarketPriceApiError(
      await readErrorMessage(response, 'Không thể thêm nguồn giá đối chiếu mới.'),
      response.status,
    );
  }
  return (await response.json()) as AdminTourMarketPriceReferenceDto;
}

export async function updateAdminTourMarketPrice(
  tourId: string,
  referenceId: string,
  input: UpsertTourMarketPriceInput,
): Promise<AdminTourMarketPriceReferenceDto> {
  const response = await fetch(
    `/api/admin/tours/${encodeURIComponent(tourId)}/market-prices/${encodeURIComponent(referenceId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    throw new AdminMarketPriceApiError(
      await readErrorMessage(response, 'Không thể cập nhật nguồn giá đối chiếu.'),
      response.status,
    );
  }
  return (await response.json()) as AdminTourMarketPriceReferenceDto;
}

export async function deleteAdminTourMarketPrice(
  tourId: string,
  referenceId: string,
): Promise<void> {
  const response = await fetch(
    `/api/admin/tours/${encodeURIComponent(tourId)}/market-prices/${encodeURIComponent(referenceId)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    },
  );
  if (!response.ok) {
    throw new AdminMarketPriceApiError(
      await readErrorMessage(response, 'Không thể xóa nguồn giá đối chiếu.'),
      response.status,
    );
  }
}

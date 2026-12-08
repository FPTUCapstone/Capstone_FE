import type {
  ApproveOperatorApplicationResponseDto,
  RejectOperatorApplicationResponseDto,
  TourOperatorApplicationDetailDto,
} from '@/types/tour-operator-application';

import { UNCONFIRMED_RESPONSE } from './errorCodes';

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    public errorCode: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function readError(response: Response, fallback: string): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : undefined;
  const message = [record?.detail, record?.title, record?.message].find(value => typeof value === 'string');
  const code = [record?.errorCode, record?.code].find(value => typeof value === 'string');
  return new ApiError(
    response.status,
    typeof code === 'string' ? code : 'TOUR_OPERATOR_APPLICATION_REQUEST_FAILED',
    typeof message === 'string' ? message : fallback,
  );
}

/** Number of Tour Operator applications awaiting a Staff decision (UC-49/50). */
export async function fetchPendingOperatorApplicationCount(signal?: AbortSignal): Promise<number> {
  const query = new URLSearchParams({ page: '1', status: 'Pending' });
  const response = await fetch(`/api/admin/tour-operator-applications?${query}`, { cache: 'no-store', signal });
  if (!response.ok) throw await readError(response, 'Pending applications could not be loaded.');
  const body: unknown = await response.json().catch(() => null);
  const totalCount = body && typeof body === 'object' ? (body as { totalCount?: unknown }).totalCount : undefined;
  if (typeof totalCount !== 'number' || !Number.isInteger(totalCount) || totalCount < 0) {
    throw new ApiError(response.status, UNCONFIRMED_RESPONSE, 'Pending applications could not be confirmed.');
  }
  return totalCount;
}

/**
 * Reads a decision result and accepts it only when the Backend confirms the expected
 * application status. Anything else is reported as unconfirmed, never as success.
 */
async function readDecision<T>(response: Response, expectedStatus: 'Approved' | 'Rejected'): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  const record = body && typeof body === 'object' && !Array.isArray(body)
    ? body as Record<string, unknown>
    : null;
  if (!record || record.applicationStatus !== expectedStatus) {
    throw new ApiError(response.status, UNCONFIRMED_RESPONSE, 'The decision result could not be confirmed.');
  }
  return record as T;
}

export async function fetchOperatorApplicationDetail(userId: number): Promise<TourOperatorApplicationDetailDto> {
  const response = await fetch(`/api/admin/tour-operator-applications/${userId}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) throw await readError(response, 'Unable to load this Tour Operator application.');
  return response.json() as Promise<TourOperatorApplicationDetailDto>;
}

export async function approveOperatorApplication(userId: number): Promise<ApproveOperatorApplicationResponseDto> {
  const response = await fetch(`/api/admin/tour-operator-applications/${userId}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw await readError(response, 'Unable to approve this Tour Operator application.');
  return readDecision<ApproveOperatorApplicationResponseDto>(response, 'Approved');
}

export async function rejectOperatorApplication(
  userId: number,
  reason: string,
): Promise<RejectOperatorApplicationResponseDto> {
  const response = await fetch(`/api/admin/tour-operator-applications/${userId}/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) throw await readError(response, 'Unable to reject this Tour Operator application.');
  return readDecision<RejectOperatorApplicationResponseDto>(response, 'Rejected');
}

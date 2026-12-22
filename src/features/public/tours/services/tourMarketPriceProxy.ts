import 'server-only';

import { NextResponse } from 'next/server';

import { BackendConfigurationError, fetchBackend } from '@/lib/server/backend';

const JSON_HEADERS = { 'Content-Type': 'application/problem+json' };
const TOUR_ID_PATTERN = /^\d{1,19}$/;
const MAX_SUMMARY_IDS = 50;

function problem(status: number, title: string, errorCode: string): NextResponse {
  return NextResponse.json({ status, title, errorCode }, { status, headers: JSON_HEADERS });
}

export async function proxyTourMarketPrices(tourId: string): Promise<Response> {
  if (!TOUR_ID_PATTERN.test(tourId)) {
    return problem(404, 'Gói tour không tồn tại hoặc đã ngừng hiển thị công khai.', 'tour.not_found');
  }

  try {
    const upstream = await fetchBackend(`/api/v1/tours/${encodeURIComponent(tourId)}/market-prices`, {
      headers: { Accept: 'application/json, application/problem+json' },
    });
    const body = await upstream.arrayBuffer();
    const contentType = upstream.headers.get('content-type') ?? 'application/json';
    return new Response(body, {
      status: upstream.status,
      headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof BackendConfigurationError) {
      return problem(503, 'Dịch vụ so sánh giá tour chưa được cấu hình.', 'tour_market_price.service_unavailable');
    }
    return problem(502, 'Không thể kết nối máy chủ so sánh giá tour.', 'tour_market_price.upstream_unavailable');
  }
}

export async function proxyTourMarketPriceSummaries(rawTourIds: string | null): Promise<Response> {
  const tokens = (rawTourIds ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (tokens.length > MAX_SUMMARY_IDS) {
    return problem(400, `Chỉ hỗ trợ tối đa ${MAX_SUMMARY_IDS} mã tour mỗi lần gọi.`, 'tour_market_price.invalid_request');
  }

  for (const token of tokens) {
    if (!TOUR_ID_PATTERN.test(token)) {
      return problem(400, `Mã tour không hợp lệ: ${token}.`, 'tour_market_price.invalid_request');
    }
  }

  if (tokens.length === 0) {
    return NextResponse.json(
      { items: [], asOfUtc: new Date().toISOString() },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const query = encodeURIComponent(tokens.join(','));
    const upstream = await fetchBackend(`/api/v1/tours/market-price-summaries?tourIds=${query}`, {
      headers: { Accept: 'application/json, application/problem+json' },
    });
    const body = await upstream.arrayBuffer();
    const contentType = upstream.headers.get('content-type') ?? 'application/json';
    return new Response(body, {
      status: upstream.status,
      headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof BackendConfigurationError) {
      return problem(503, 'Dịch vụ so sánh giá tour chưa được cấu hình.', 'tour_market_price.service_unavailable');
    }
    return problem(502, 'Không thể kết nối máy chủ so sánh giá tour.', 'tour_market_price.upstream_unavailable');
  }
}

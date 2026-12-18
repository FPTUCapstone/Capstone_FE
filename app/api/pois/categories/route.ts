import { NextResponse } from 'next/server';

import { BackendConfigurationError, fetchBackend } from '@/lib/server/backend';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const upstream = await fetchBackend('/api/v1/pois/categories', {
      headers: { Accept: 'application/json, application/problem+json' },
    });

    if (upstream.ok) {
      const body = await upstream.arrayBuffer();
      return new Response(body, {
        status: upstream.status,
        headers: {
          'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    if (upstream.status === 400 || upstream.status === 404) {
      return NextResponse.json(
        { status: 503, title: 'Chưa tải được danh mục. Vui lòng thử lại.', errorCode: 'Poi.ServiceUnavailable' },
        { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60', 'Content-Type': 'application/problem+json' } },
      );
    }

    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/problem+json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof BackendConfigurationError) {
      return NextResponse.json(
        { status: 503, title: 'Dịch vụ khám phá chưa được cấu hình.', errorCode: 'Poi.ServiceUnavailable' },
        { status: 503, headers: { 'Content-Type': 'application/problem+json' } },
      );
    }
    return NextResponse.json(
      { status: 502, title: 'Không thể kết nối máy chủ khám phá.', errorCode: 'Poi.UpstreamUnavailable' },
      { status: 502, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }
}

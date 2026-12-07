import { proxyAdminMessages } from '@/features/admin/messages/adminMessagesProxy';

interface RouteContext {
  params: Promise<{ segments: string[] }>;
}

export async function GET(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyAdminMessages(request, segments);
}

export async function POST(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyAdminMessages(request, segments);
}

export async function PUT(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyAdminMessages(request, segments);
}

export async function DELETE(request: Request, context: RouteContext) {
  const { segments } = await context.params;
  return proxyAdminMessages(request, segments);
}

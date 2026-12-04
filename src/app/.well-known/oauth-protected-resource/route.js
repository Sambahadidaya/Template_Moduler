import { NextResponse } from 'next/server';
import {
  buildMcpCorsHeaders,
  buildProtectedResourceMetadata,
  resolveMcpOrigin,
} from '@modules/ai/services/mcp-oauth.service';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: buildMcpCorsHeaders() });
}

export async function GET(request) {
  const origin = resolveMcpOrigin(request);
  return NextResponse.json(buildProtectedResourceMetadata(origin), {
    status: 200,
    headers: buildMcpCorsHeaders(),
  });
}

import { NextResponse } from 'next/server';
import {
  buildAuthorizationServerMetadata,
  buildMcpCorsHeaders,
  resolveMcpOrigin,
} from '@modules/ai/services/mcp-oauth.service';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: buildMcpCorsHeaders() });
}

export async function GET(request) {
  const origin = resolveMcpOrigin(request);
  return NextResponse.json(buildAuthorizationServerMetadata(origin), {
    status: 200,
    headers: buildMcpCorsHeaders(),
  });
}

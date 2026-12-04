import { NextResponse } from 'next/server';
import {
  buildMcpCorsHeaders,
  registerDynamicOAuthClient,
} from '@modules/ai/services/mcp-oauth.service';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: buildMcpCorsHeaders() });
}

export async function POST(request) {
  const corsHeaders = buildMcpCorsHeaders();
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_client_metadata', error_description: 'Payload JSON tidak valid.' },
      { status: 400, headers: corsHeaders }
    );
  }

  const res = registerDynamicOAuthClient(body);
  if (!res.ok) {
    return NextResponse.json(
      { error: 'invalid_client_metadata', error_description: res.error },
      { status: 400, headers: corsHeaders }
    );
  }

  return NextResponse.json(res.client, { status: 201, headers: corsHeaders });
}

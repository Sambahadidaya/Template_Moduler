import { NextResponse } from 'next/server';
import {
  buildMcpCorsHeaders,
  exchangeOAuthAuthorizationCode,
} from '@modules/ai/services/mcp-oauth.service';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: buildMcpCorsHeaders() });
}

export async function POST(request) {
  const corsHeaders = buildMcpCorsHeaders();
  const contentType = String(request.headers.get('content-type') || '').toLowerCase();

  let params = {};
  try {
    if (contentType.includes('application/json')) {
      params = await request.json();
    } else {
      const formText = await request.text();
      const search = new URLSearchParams(formText);
      params = Object.fromEntries(search.entries());
    }
  } catch {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Body token request tidak valid.' },
      { status: 400, headers: corsHeaders }
    );
  }

  // Dukungan client_secret_basic bila klien mengirim Basic Auth header
  let clientId = params.client_id || '';
  const authHeader = request.headers.get('authorization') || '';
  if (!clientId && authHeader.toLowerCase().startsWith('basic ')) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf8');
      const [idPart] = decoded.split(':');
      if (idPart) clientId = decodeURIComponent(idPart);
    } catch {
      // Abaikan
    }
  }

  if (params.grant_type !== 'authorization_code') {
    return NextResponse.json(
      {
        error: 'unsupported_grant_type',
        error_description: 'Hanya grant_type=authorization_code yang didukung.',
      },
      { status: 400, headers: corsHeaders }
    );
  }

  const exchange = await exchangeOAuthAuthorizationCode({
    code: params.code,
    redirectUri: params.redirect_uri,
    clientId,
    codeVerifier: params.code_verifier,
  });

  if (!exchange.ok) {
    return NextResponse.json(
      {
        error: exchange.error || 'invalid_grant',
        error_description: exchange.errorDescription || 'Pertukaran token gagal.',
      },
      { status: 400, headers: corsHeaders }
    );
  }

  return NextResponse.json(exchange.tokenResponse, {
    status: 200,
    headers: corsHeaders,
  });
}

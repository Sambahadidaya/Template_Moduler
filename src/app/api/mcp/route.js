import { NextResponse } from 'next/server';
import {
  authenticateMcpBearerToken,
  handleMcpJsonRpcRequest,
  MCP_PROTOCOL_VERSION,
} from '@modules/ai/services/mcp-server.service';
import {
  buildMcpCorsHeaders,
  buildWwwAuthenticateHeader,
  resolveMcpOrigin,
} from '@modules/ai/services/mcp-oauth.service';

/**
 * Endpoint Eksternal Remote MCP Server (Streamable HTTP JSON-RPC 2.0).
 * Mendukung:
 * 1. Gemini Web / ChatGPT / Claude Web via OAuth 2.1 + PKCE + RFC 9728 Discovery.
 * 2. Gemini CLI / Claude Desktop / Cursor via Bearer Personal Access Token (wbmcp_...).
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: buildMcpCorsHeaders(),
  });
}

export async function GET(request) {
  const origin = resolveMcpOrigin(request);
  const corsHeaders = buildMcpCorsHeaders();
  const authHeader = request.headers.get('authorization') || '';

  if (!authHeader) {
    return NextResponse.json(
      {
        error: 'unauthorized',
        error_description: 'Bearer token diperlukan. Gunakan OAuth 2.1 discovery untuk autentikasi.',
      },
      {
        status: 401,
        headers: {
          ...corsHeaders,
          'WWW-Authenticate': buildWwwAuthenticateHeader(origin),
        },
      }
    );
  }

  // Sesuai MCP Streamable HTTP Spec 2025-03-26:
  // Server stateless yang tidak menyediakan SSE push pada GET wajib mengembalikan 405.
  return new NextResponse(null, {
    status: 405,
    headers: {
      ...corsHeaders,
      Allow: 'POST, DELETE, OPTIONS',
      'Mcp-Protocol-Version': MCP_PROTOCOL_VERSION,
    },
  });
}

export async function DELETE() {
  return new NextResponse(null, {
    status: 204,
    headers: buildMcpCorsHeaders(),
  });
}

export async function POST(request) {
  const origin = resolveMcpOrigin(request);
  const corsHeaders = buildMcpCorsHeaders();

  const auth = await authenticateMcpBearerToken(request.headers.get('authorization') || '');
  if (!auth.ok) {
    const status = auth.status || 401;
    const headers = {
      ...corsHeaders,
      'Mcp-Protocol-Version': MCP_PROTOCOL_VERSION,
    };
    if (status === 401) {
      headers['WWW-Authenticate'] = buildWwwAuthenticateHeader(origin);
    }

    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32001,
          message: auth.error,
        },
      },
      { status, headers }
    );
  }

  let rpcBody;
  try {
    rpcBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: 'Payload JSON-RPC tidak valid.',
        },
      },
      { status: 400, headers: corsHeaders }
    );
  }

  // Sesuai spesifikasi MCP Streamable HTTP: JSON-RPC notification (tanpa id) mengembalikan 202 Accepted
  const isNotification =
    rpcBody &&
    typeof rpcBody.method === 'string' &&
    (rpcBody.method.startsWith('notifications/') ||
      (rpcBody.id === undefined && rpcBody.method !== 'initialize'));

  if (isNotification) {
    return new NextResponse(null, {
      status: 202,
      headers: {
        ...corsHeaders,
        'Mcp-Protocol-Version': MCP_PROTOCOL_VERSION,
      },
    });
  }

  const responsePayload = await handleMcpJsonRpcRequest({
    rpcBody,
    admin: auth.admin,
    tokenRow: auth.tokenRow,
    settings: auth.settings,
  });

  return NextResponse.json(responsePayload, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Mcp-Protocol-Version': MCP_PROTOCOL_VERSION,
    },
  });
}

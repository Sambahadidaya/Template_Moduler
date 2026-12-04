import crypto from 'node:crypto';
import { getServerEnv } from '@/config/env.server';
import {
  decryptSensitiveData,
  encryptSensitiveData,
  sha256Hex,
  signHmacSha256,
} from '@security/encryption';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { MCP_TOOLS_CATALOG } from './mcp-server.service';

export function resolveMcpOrigin(request) {
  try {
    const envBase = String(getServerEnv().APP_BASE_URL || '').trim();
    if (envBase && /^https?:\/\//i.test(envBase)) {
      return new URL(envBase).origin;
    }
  } catch {
    // Fallback ke origin request
  }

  try {
    const proto = request?.headers?.get('x-forwarded-proto') || 'https';
    const host =
      request?.headers?.get('x-forwarded-host') || request?.headers?.get('host');
    if (host) {
      return `${proto}://${host}`;
    }
    return new URL(request.url).origin;
  } catch {
    return 'https://localhost:3000';
  }
}

export function buildMcpCorsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Accept, Mcp-Session-Id, Mcp-Protocol-Version',
    'Access-Control-Expose-Headers':
      'Mcp-Session-Id, Mcp-Protocol-Version, WWW-Authenticate',
    'Cache-Control': 'no-store',
  };
}

export function buildWwwAuthenticateHeader(origin) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  return `Bearer realm="webmoduler1-mcp", resource_metadata="${cleanOrigin}/.well-known/oauth-protected-resource"`;
}

export function buildProtectedResourceMetadata(origin) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  return {
    resource: `${cleanOrigin}/api/mcp`,
    authorization_servers: [cleanOrigin],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp:read', 'mcp:write'],
    resource_name: 'webmoduler1 MCP Server',
  };
}

export function buildAuthorizationServerMetadata(origin) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  return {
    issuer: cleanOrigin,
    authorization_endpoint: `${cleanOrigin}/mcp-oauth/authorize`,
    token_endpoint: `${cleanOrigin}/api/mcp/oauth/token`,
    registration_endpoint: `${cleanOrigin}/api/mcp/oauth/register`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code'],
    token_endpoint_auth_methods_supported: [
      'none',
      'client_secret_post',
      'client_secret_basic',
    ],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: ['mcp:read', 'mcp:write'],
  };
}

export function validateOAuthRedirectUri(rawUri = '') {
  const trimmed = String(rawUri || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'redirect_uri wajib diisi.' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Format redirect_uri tidak valid.' };
  }

  const isLocal =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]';

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    return {
      valid: false,
      reason: 'redirect_uri harus menggunakan HTTPS (atau http://localhost untuk pengembangan).',
    };
  }

  return { valid: true, normalizedUri: parsed.toString() };
}

/**
 * Dynamic Client Registration (RFC 7591) stateless untuk Gemini Web, ChatGPT, Claude Web.
 */
export function registerDynamicOAuthClient(rawBody = {}) {
  const clientName = String(rawBody?.client_name || 'MCP Web Client').trim().slice(0, 80);
  const redirectUris = Array.isArray(rawBody?.redirect_uris)
    ? rawBody.redirect_uris
    : [];

  if (redirectUris.length === 0) {
    return { ok: false, error: 'redirect_uris wajib berisi minimal 1 URL.' };
  }

  const validatedUris = [];
  for (const uri of redirectUris) {
    const check = validateOAuthRedirectUri(uri);
    if (!check.valid) {
      return { ok: false, error: check.reason };
    }
    validatedUris.push(check.normalizedUri);
  }

  const authMethod = String(rawBody?.token_endpoint_auth_method || 'none');
  const clientId = `wbmcp_cli_${crypto.randomBytes(12).toString('base64url')}`;
  const issuedAt = Math.floor(Date.now() / 1000);

  let clientSecret = undefined;
  if (authMethod !== 'none') {
    const { APP_SIGNING_SECRET } = getServerEnv();
    clientSecret = `wbmcp_sec_${signHmacSha256(APP_SIGNING_SECRET, clientId).slice(0, 32)}`;
  }

  return {
    ok: true,
    client: {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret, client_secret_expires_at: 0 } : {}),
      client_id_issued_at: issuedAt,
      client_name: clientName,
      redirect_uris: validatedUris,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: authMethod,
    },
  };
}

/**
 * Membuat Authorization Code terenkripsi AES-256-GCM berumur 5 menit (stateless, Vercel safe).
 */
export function createEncryptedOAuthCode({
  adminId,
  clientId,
  clientName,
  redirectUri,
  codeChallenge,
  codeChallengeMethod = 'S256',
  scope = 'mcp:read',
  allowedTools = [],
}) {
  const payload = {
    v: 1,
    adminId,
    clientId: String(clientId || ''),
    clientName: String(clientName || 'MCP Web Client').slice(0, 80),
    redirectUri: String(redirectUri || ''),
    codeChallenge: String(codeChallenge || ''),
    codeChallengeMethod: String(codeChallengeMethod || 'S256'),
    scope: String(scope || 'mcp:read'),
    allowedTools:
      Array.isArray(allowedTools) && allowedTools.length > 0
        ? allowedTools
        : MCP_TOOLS_CATALOG.map((t) => t.name),
    nonce: crypto.randomBytes(8).toString('hex'),
    exp: Date.now() + 5 * 60 * 1000, // 5 menit
  };

  return encryptSensitiveData(JSON.stringify(payload));
}

function verifyPkceS256(codeVerifier, expectedChallenge) {
  if (!codeVerifier || !expectedChallenge) return false;
  const computed = crypto
    .createHash('sha256')
    .update(String(codeVerifier), 'utf8')
    .digest('base64url');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(String(expectedChallenge), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Menukar Authorization Code + PKCE verifier menjadi MCP Access Token nyata di public.ai_mcp_tokens.
 */
export async function exchangeOAuthAuthorizationCode({
  code,
  redirectUri,
  clientId,
  codeVerifier,
}) {
  if (!code) {
    return { ok: false, error: 'invalid_grant', errorDescription: 'Authorization code diperlukan.' };
  }

  let payload;
  try {
    const rawJson = decryptSensitiveData(String(code));
    payload = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'invalid_grant', errorDescription: 'Authorization code tidak valid.' };
  }

  if (!payload || Number(payload.exp || 0) < Date.now()) {
    return {
      ok: false,
      error: 'invalid_grant',
      errorDescription: 'Authorization code telah kedaluwarsa.',
    };
  }

  if (payload.redirectUri && redirectUri && payload.redirectUri !== redirectUri) {
    return {
      ok: false,
      error: 'invalid_grant',
      errorDescription: 'redirect_uri tidak cocok dengan permintaan otorisasi.',
    };
  }

  if (payload.clientId && clientId && payload.clientId !== clientId) {
    return {
      ok: false,
      error: 'invalid_client',
      errorDescription: 'client_id tidak cocok.',
    };
  }

  if (payload.codeChallenge) {
    const pkceOk = verifyPkceS256(codeVerifier, payload.codeChallenge);
    if (!pkceOk) {
      return {
        ok: false,
        error: 'invalid_grant',
        errorDescription: 'Verifikasi PKCE (code_verifier) gagal.',
      };
    }
  }

  // Terbitkan access token wbmcp_ nyata yang tercatat di ai_mcp_tokens agar bisa dilihat & di-revoke
  const rawToken = `wbmcp_${crypto.randomBytes(28).toString('base64url')}`;
  const tokenHash = sha256Hex(rawToken);
  const tokenPrefix = rawToken.slice(0, 14);
  const expiresInSeconds = 90 * 86400; // 90 hari
  const expiresAtIso = new Date(Date.now() + expiresInSeconds * 1000).toISOString();
  const dbScope = payload.scope === 'mcp:write' ? 'read_write' : 'read_only';

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: created, error: insertErr } = await supabaseAdmin
      .from('ai_mcp_tokens')
      .insert({
        admin_id: payload.adminId,
        token_name: `OAuth Web: ${payload.clientName || 'MCP Client'}`.slice(0, 100),
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        scope: dbScope,
        allowed_tools: payload.allowedTools,
        is_active: true,
        expires_at: expiresAtIso,
      })
      .select('id')
      .single();

    if (insertErr || !created) {
      return {
        ok: false,
        error: 'server_error',
        errorDescription: 'Gagal menyimpan token MCP OAuth pada database.',
      };
    }

    await writeAuditLog({
      actorId: payload.adminId,
      moduleId: 'ai',
      actionName: 'AI_MCP_OAUTH_TOKEN_ISSUED',
      targetTable: 'ai_mcp_tokens',
      targetId: created.id,
      payloadDiff: {
        client_name: payload.clientName,
        token_prefix: tokenPrefix,
        scope: dbScope,
      },
    });

    return {
      ok: true,
      tokenResponse: {
        access_token: rawToken,
        token_type: 'Bearer',
        expires_in: expiresInSeconds,
        scope: payload.scope || 'mcp:read',
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: 'server_error',
      errorDescription: err?.message || 'Gagal menerbitkan token OAuth.',
    };
  }
}

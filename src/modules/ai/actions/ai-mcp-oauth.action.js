'use server';

import { z } from 'zod';
import { getAuthenticatedAdminProfile } from '@security/rbac-guard';
import { isModuleEnabled } from '@core/modules/registry';
import { getAiSettings } from '../services/ai-config.service';
import {
  createEncryptedOAuthCode,
  validateOAuthRedirectUri,
} from '../services/mcp-oauth.service';

const oauthConsentSchema = z.object({
  client_id: z.string().trim().min(1).max(512),
  client_name: z.string().trim().max(160).optional().default('MCP Web Client'),
  redirect_uri: z.string().trim().min(8).max(2048),
  state: z.string().trim().max(8192).optional().default(''),
  code_challenge: z.string().trim().max(512).optional().default(''),
  code_challenge_method: z.string().trim().max(16).optional().default('S256'),
  scope: z.string().trim().max(512).optional().default('mcp:read'),
  allowed_tools: z.array(z.string().trim().min(2).max(64)).min(1).max(20),
});

export async function approveMcpOAuthConsentAction(rawInput) {
  if (!isModuleEnabled('ai')) {
    return { ok: false, error: 'Modul AI Assistant sedang dinonaktifkan.' };
  }

  const settings = await getAiSettings();
  if (!settings.route_mcp_enabled) {
    return {
      ok: false,
      error: 'Endpoint Remote MCP sedang dinonaktifkan di Konfigurasi Route AI.',
    };
  }

  const admin = await getAuthenticatedAdminProfile();
  if (!admin || !admin.is_active) {
    return { ok: false, error: 'Sesi login admin tidak valid.' };
  }

  const parsed = oauthConsentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Parameter OAuth tidak valid.',
    };
  }

  const uriCheck = validateOAuthRedirectUri(parsed.data.redirect_uri);
  if (!uriCheck.valid) {
    return { ok: false, error: uriCheck.reason };
  }

  const code = createEncryptedOAuthCode({
    adminId: admin.id,
    clientId: parsed.data.client_id,
    clientName: parsed.data.client_name,
    redirectUri: uriCheck.normalizedUri,
    codeChallenge: parsed.data.code_challenge,
    codeChallengeMethod: parsed.data.code_challenge_method,
    scope: parsed.data.scope,
    allowedTools: parsed.data.allowed_tools,
  });

  const redirectTarget = new URL(uriCheck.normalizedUri);
  redirectTarget.searchParams.set('code', code);
  if (parsed.data.state) {
    redirectTarget.searchParams.set('state', parsed.data.state);
  }

  return {
    ok: true,
    redirectUrl: redirectTarget.toString(),
  };
}

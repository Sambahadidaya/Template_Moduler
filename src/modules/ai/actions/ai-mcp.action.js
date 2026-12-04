'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requirePagePermission } from '@security/rbac-guard';
import { sha256Hex } from '@security/encryption';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiMcpTokenCreateSchema } from '../schemas/ai.schema';

export async function createAiMcpTokenAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiMcpTokenCreateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi MCP Token tidak valid.',
    };
  }

  try {
    const rawSecret = `wbmcp_${crypto.randomBytes(28).toString('base64url')}`;
    const tokenHash = sha256Hex(rawSecret);
    const tokenPrefix = rawSecret.slice(0, 14);
    const expiresAt = parsed.data.expires_in_days
      ? new Date(Date.now() + parsed.data.expires_in_days * 86400 * 1000).toISOString()
      : null;

    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('ai_mcp_tokens')
      .insert({
        admin_id: guard.admin.id,
        token_name: parsed.data.token_name,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        scope: parsed.data.scope,
        allowed_tools: parsed.data.allowed_tools,
        is_active: true,
        expires_at: expiresAt,
      })
      .select(
        'id, admin_id, token_name, token_prefix, scope, allowed_tools, is_active, expires_at, last_used_at, usage_count, created_at'
      )
      .single();

    if (error) {
      return { ok: false, error: `Gagal membuat token MCP: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_MCP_TOKEN_CREATED',
      targetTable: 'ai_mcp_tokens',
      targetId: data.id,
      payloadDiff: {
        token_name: data.token_name,
        token_prefix: data.token_prefix,
        scope: data.scope,
      },
    });

    revalidatePath('/ai/config');
    return {
      ok: true,
      token: data,
      // Plaintext token hanya dikembalikan 1 kali saat pembuatan!
      plainTokenOnce: rawSecret,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal membuat token MCP.' };
  }
}

export async function revokeAiMcpTokenAction(tokenId) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin.from('ai_mcp_tokens').delete().eq('id', tokenId);
    if (!guard.admin.is_superadmin) {
      query = query.eq('admin_id', guard.admin.id);
    }

    const { error } = await query;
    if (error) {
      return { ok: false, error: `Gagal mencabut token MCP: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_MCP_TOKEN_REVOKED',
      targetTable: 'ai_mcp_tokens',
      targetId: String(tokenId),
      payloadDiff: {},
    });

    revalidatePath('/ai/config');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal mencabut token MCP.' };
  }
}

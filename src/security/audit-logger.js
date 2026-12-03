import { headers } from 'next/headers';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { hashIpAddress } from './encryption';

/**
 * Mencatat setiap mutasi finansial, akuntansi, dan perubahan RBAC ke tabel audit_logs.
 */
export async function writeAuditLog({
  actorId = null,
  moduleId = 'setting',
  actionName,
  targetTable,
  targetId,
  payloadDiff = {},
}) {
  let ipHash = null;
  try {
    const hdrs = await headers();
    const rawIp = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    ipHash = hashIpAddress(rawIp);
  } catch {
    ipHash = hashIpAddress('127.0.0.1');
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    await supabaseAdmin.from('audit_logs').insert({
      actor_id: actorId,
      module_id: moduleId,
      action_name: String(actionName).slice(0, 64),
      target_table: String(targetTable).slice(0, 48),
      target_id: String(targetId).slice(0, 64),
      payload_diff: payloadDiff || {},
      ip_hash: ipHash,
    });
    return { recorded: true, mode: 'supabase' };
  } catch {
    return { recorded: false };
  }
}

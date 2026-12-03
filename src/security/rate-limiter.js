import { headers } from 'next/headers';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { SECURITY_CONFIG } from '@/config/security.config';
import { hashIpAddress } from './encryption';

/**
 * Stateless Rate Limiter untuk Vercel Serverless menggunakan RPC PostgreSQL check_rate_limit.
 * Dilengkapi aturan Vercel Firewall pada layer edge.
 */
export async function enforceRateLimit(scopeKey = 'serverMutation', customIdentifier = '') {
  const rule = SECURITY_CONFIG.rateLimits[scopeKey] || SECURITY_CONFIG.rateLimits.serverMutation;

  let clientIp = '127.0.0.1';
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get('x-forwarded-for');
    clientIp = forwarded ? forwarded.split(',')[0].trim() : hdrs.get('x-real-ip') || '127.0.0.1';
  } catch {
    clientIp = '127.0.0.1';
  }

  const ipDigest = hashIpAddress(clientIp).slice(0, 24);
  const bucketKey = `${scopeKey}:${ipDigest}${customIdentifier ? `:${customIdentifier.slice(0, 24)}` : ''}`;

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('check_rate_limit', {
      p_bucket_key: bucketKey,
      p_max_hits: rule.maxHits,
      p_window_seconds: rule.windowSeconds,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      return { allowed: true, remaining: 1, resetAt: null };
    }

    const row = data[0];
    return {
      allowed: Boolean(row.allowed),
      remaining: Number(row.remaining ?? 0),
      resetAt: row.reset_at,
    };
  } catch {
    return { allowed: true, remaining: 1, resetAt: null };
  }
}

'use server';

import { revalidatePath } from 'next/cache';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiFaqSchema } from '../schemas/ai.schema';

export async function saveAiFaqEntryAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: rawInput?.id ? 'edit' : 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiFaqSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Data FAQ / Data Mentah tidak valid.',
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const payload = {
      title: parsed.data.title,
      category: parsed.data.category,
      data_type: parsed.data.data_type,
      question_keywords: parsed.data.question_keywords,
      content: parsed.data.content,
      priority: parsed.data.priority,
      is_active: parsed.data.is_active,
      updated_by: guard.admin.id,
      updated_at: new Date().toISOString(),
    };

    let result;
    if (parsed.data.id) {
      result = await supabaseAdmin
        .from('ai_faq_entries')
        .update(payload)
        .eq('id', parsed.data.id)
        .select('*')
        .single();
    } else {
      result = await supabaseAdmin
        .from('ai_faq_entries')
        .insert({
          ...payload,
          created_by: guard.admin.id,
        })
        .select('*')
        .single();
    }

    if (result.error) {
      return { ok: false, error: `Gagal menyimpan FAQ: ${result.error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: parsed.data.id ? 'AI_FAQ_UPDATED' : 'AI_FAQ_CREATED',
      targetTable: 'ai_faq_entries',
      targetId: result.data.id,
      payloadDiff: { title: result.data.title, data_type: result.data.data_type },
    });

    revalidatePath('/ai/config');
    return { ok: true, entry: result.data };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menyimpan entri FAQ.' };
  }
}

export async function deleteAiFaqEntryAction(faqId) {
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
    const { error } = await supabaseAdmin.from('ai_faq_entries').delete().eq('id', faqId);
    if (error) {
      return { ok: false, error: `Gagal menghapus FAQ: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_FAQ_DELETED',
      targetTable: 'ai_faq_entries',
      targetId: String(faqId),
      payloadDiff: {},
    });

    revalidatePath('/ai/config');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menghapus FAQ.' };
  }
}

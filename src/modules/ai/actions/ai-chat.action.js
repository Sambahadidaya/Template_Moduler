'use server';

import { revalidatePath } from 'next/cache';
import { requirePagePermission } from '@security/rbac-guard';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiChatSendSchema } from '../schemas/ai.schema';
import { runAiChatTurn } from '../engines/ai-orchestrator';

export async function listChatSessionsAction() {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/chat',
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason, sessions: [] };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('ai_chat_sessions')
      .select('id, title, category, last_message_at, created_at')
      .eq('admin_id', guard.admin.id)
      .order('last_message_at', { ascending: false })
      .limit(40);

    return { ok: true, sessions: data || [] };
  } catch {
    return { ok: true, sessions: [] };
  }
}

export async function getChatSessionMessagesAction(sessionId) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/chat',
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason, messages: [] };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: session } = await supabaseAdmin
      .from('ai_chat_sessions')
      .select('id, admin_id')
      .eq('id', sessionId)
      .maybeSingle();

    if (!session || (session.admin_id !== guard.admin.id && !guard.admin.is_superadmin)) {
      return { ok: false, error: 'Sesi percakapan tidak ditemukan.', messages: [] };
    }

    const { data: messages } = await supabaseAdmin
      .from('ai_chat_messages')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(100);

    return { ok: true, messages: messages || [] };
  } catch {
    return { ok: false, error: 'Gagal memuat pesan sesi.', messages: [] };
  }
}

export async function deleteChatSessionAction(sessionId) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/chat',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin.from('ai_chat_sessions').delete().eq('id', sessionId);
    if (!guard.admin.is_superadmin) {
      query = query.eq('admin_id', guard.admin.id);
    }
    const { error } = await query;
    if (error) {
      return { ok: false, error: error.message };
    }
    revalidatePath('/ai/chat');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menghapus sesi.' };
  }
}

export async function sendAiChatMessageAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/chat',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiChatSendSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Pesan tidak valid.',
    };
  }

  const supabaseAdmin = createSupabaseAdminClient();
  let sessionId = parsed.data.session_id || null;
  let createdSession = null;

  try {
    if (!sessionId) {
      const autoTitle = parsed.data.message.slice(0, 68) || 'Percakapan Baru';
      const { data: newSession, error: sessErr } = await supabaseAdmin
        .from('ai_chat_sessions')
        .insert({
          admin_id: guard.admin.id,
          title: autoTitle,
          category: 'general',
          last_message_at: new Date().toISOString(),
        })
        .select('id, title, category, last_message_at, created_at')
        .single();

      if (sessErr || !newSession) {
        return { ok: false, error: 'Gagal membuat sesi chat baru.' };
      }
      sessionId = newSession.id;
      createdSession = newSession;
    } else {
      const { data: existing } = await supabaseAdmin
        .from('ai_chat_sessions')
        .select('id, admin_id')
        .eq('id', sessionId)
        .maybeSingle();

      if (!existing || (existing.admin_id !== guard.admin.id && !guard.admin.is_superadmin)) {
        return { ok: false, error: 'Sesi percakapan tidak valid.' };
      }
    }

    // Ambil histori sesi untuk konteks
    const { data: prevMsgs } = await supabaseAdmin
      .from('ai_chat_messages')
      .select('role, content')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(30);

    // Simpan pesan user
    const { data: savedUserMsg } = await supabaseAdmin
      .from('ai_chat_messages')
      .insert({
        session_id: sessionId,
        admin_id: guard.admin.id,
        role: 'user',
        content: parsed.data.message,
        status: 'success',
      })
      .select('*')
      .single();

    // Jalankan orkestrator AI 6-Lapis
    const aiResult = await runAiChatTurn({
      admin: guard.admin,
      sessionId,
      historyMessages: prevMsgs || [],
      userMessage: parsed.data.message,
      preferredProvider: parsed.data.preferred_provider || 'auto',
      sourceChannel: 'chat',
    });

    if (!aiResult.ok) {
      return {
        ok: false,
        sessionId,
        createdSession,
        userMessage: savedUserMsg,
        status: aiResult.status,
        error: aiResult.error,
      };
    }

    // Simpan pesan balasan AI
    const { data: savedAssistantMsg } = await supabaseAdmin
      .from('ai_chat_messages')
      .insert({
        session_id: sessionId,
        admin_id: guard.admin.id,
        role: 'assistant',
        content: aiResult.answer,
        provider_code: aiResult.providerCode,
        model_name: aiResult.modelName,
        api_key_id: aiResult.apiKeyId || null,
        tokens_input: aiResult.tokensInput,
        tokens_output: aiResult.tokensOutput,
        total_tokens: aiResult.totalTokens,
        processing_ms: aiResult.processingMs,
        latency_ms: aiResult.latencyMs,
        status: aiResult.status,
        metadata_json: {
          account_label: aiResult.accountLabel,
          category: aiResult.category,
          failover_attempts: aiResult.failoverAttempts,
          accessed_modules: aiResult.accessedModules,
          matched_faq_titles: aiResult.matchedFaqTitles,
        },
      })
      .select('*')
      .single();

    await supabaseAdmin
      .from('ai_chat_sessions')
      .update({
        category: aiResult.category || 'general',
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId);

    revalidatePath('/ai/history');
    return {
      ok: true,
      sessionId,
      createdSession,
      userMessage: savedUserMsg,
      assistantMessage: savedAssistantMsg,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal memproses pesan chat AI.' };
  }
}

import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { getAiSettings, listAiProviders } from '../services/ai-config.service';
import { hasModuleReadAccess } from '../engines/data-query-resolver';
import { AiChatWorkspace } from '../components/AiChatWorkspace';

export default async function AiChatPage() {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/chat',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [settings, providers] = await Promise.all([getAiSettings(), listAiProviders()]);
  const enabledProviders = providers.filter((p) => p.is_enabled);

  let initialSessions = [];
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('ai_chat_sessions')
      .select('id, title, category, last_message_at, created_at')
      .eq('admin_id', guard.admin.id)
      .order('last_message_at', { ascending: false })
      .limit(40);
    initialSessions = data || [];
  } catch {
    initialSessions = [];
  }

  const candidateModules = [
    { id: 'finance', enabled: settings.route_chat_data_finance },
    { id: 'accounting', enabled: settings.route_chat_data_accounting },
    { id: 'form', enabled: settings.route_chat_data_form },
    { id: 'qrcode', enabled: settings.route_chat_data_qrcode },
  ];
  const accessibleModules = candidateModules
    .filter((m) => m.enabled && hasModuleReadAccess(guard.admin, m.id))
    .map((m) => m.id);

  return (
    <AiChatWorkspace
      initialSessions={initialSessions}
      enabledProviders={enabledProviders}
      maxInputChars={settings.max_input_chars || 4000}
      accessibleModules={accessibleModules}
      adminName={guard.admin.full_name || guard.admin.username}
    />
  );
}

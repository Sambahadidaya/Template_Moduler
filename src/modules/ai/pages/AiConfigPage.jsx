import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getServerEnv } from '@/config/env.server';
import { getCompleteAiConfigBundle } from '../services/ai-config.service';
import { AiConfigHubView } from '../views/AiConfigHubView';

export default async function AiConfigPage() {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const bundle = await getCompleteAiConfigBundle(guard.admin);
  let appBaseUrl = '';
  try {
    appBaseUrl = getServerEnv().APP_BASE_URL || '';
  } catch {
    appBaseUrl = '';
  }

  return (
    <AiConfigHubView
      initialSettings={bundle.settings}
      initialProviders={bundle.providers}
      initialApiKeys={bundle.apiKeys}
      initialFaqs={bundle.faqs}
      initialMcpTokens={bundle.mcpTokens}
      appBaseUrl={appBaseUrl}
    />
  );
}

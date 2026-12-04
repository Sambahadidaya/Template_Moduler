import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getAiSettings } from '../services/ai-config.service';
import { queryAiHistoryData } from '../services/ai-history.service';
import { AiHistoryWorkspace } from '../components/AiHistoryWorkspace';

export default async function AiHistoryPage() {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/history',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [historyData, settings] = await Promise.all([
    queryAiHistoryData({ limit: 100 }),
    getAiSettings(),
  ]);

  return (
    <AiHistoryWorkspace
      initialLogs={historyData.logs}
      initialProviderSummaries={historyData.providerSummaries}
      initialAdminLeaderboard={historyData.adminLeaderboard}
      canDeleteHistory={Boolean(guard.permissions?.can_delete || guard.admin?.is_superadmin)}
      retentionDays={settings.history_retention_days || 90}
    />
  );
}

import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { Icon } from '@ui/Icon';
import { DashboardRefreshBar } from '@/components/feedback/DashboardRefreshBar';
import { requirePagePermission } from '@security/rbac-guard';
import { formatDateShort } from '@/lib/date';
import { getAiDashboardData } from '../services/ai-dashboard.service';

const STATUS_BADGE_MAP = {
  success: { variant: 'success', label: 'Sukses' },
  failover_recovered: { variant: 'info', label: 'Failover OK' },
  failed: { variant: 'danger', label: 'Gagal' },
  rate_limited: { variant: 'warning', label: 'Rate Limit' },
  unauthorized_data: { variant: 'warning', label: 'RBAC Ditolak' },
  security_blocked: { variant: 'danger', label: 'Guard Blokir' },
};

export default async function AiDashboardPage() {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const data = await getAiDashboardData();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Dashboard AI Assistant</h1>
          <p className="text-xs text-text-muted">
            Ringkasan pemakaian AI multi-provider (mv_ai_dashboard), konsumsi token, latency, dan aktivitas admin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/ai/history">
            <Button variant="secondary" size="sm">
              <Icon name="History" size={14} />
              <span>Riwayat & Analitik</span>
            </Button>
          </Link>
          <Link href="/ai/config">
            <Button variant="secondary" size="sm">
              <Icon name="SlidersHorizontal" size={14} />
              <span>Konfigurasi AI</span>
            </Button>
          </Link>
          <Link href="/ai/chat">
            <Button size="sm">
              <Icon name="MessageSquare" size={14} />
              <span>Buka Chat AI</span>
            </Button>
          </Link>
        </div>
      </div>

      <DashboardRefreshBar
        viewName="mv_ai_dashboard"
        initialRefreshedAt={data.lastRefreshedAt}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Total Permintaan AI</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.totalRequests.toLocaleString('id-ID')}
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                Success Rate: <strong>{data.successRate}%</strong> ({data.failedCount} gagal/blokir)
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="Bot" size={18} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Total Token Terpakai</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.totalTokens.toLocaleString('id-ID')}
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                In: {data.totalTokensInput.toLocaleString('id-ID')} · Out:{' '}
                {data.totalTokensOutput.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="Activity" size={18} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Rata-rata Latency</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.avgLatencyMs} ms
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                Kecepatan respons rata-rata provider
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="Zap" size={18} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-text-muted">Provider & Multi-Akun</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
                {data.activeProvidersCount} / {data.totalProvidersCount}
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                {data.activeKeysCount} akun aktif
                {data.cooldownKeysCount > 0 ? ` · ${data.cooldownKeysCount} cooldown` : ''}
              </p>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-muted p-2 text-accent">
              <Icon name="Cpu" size={18} />
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          title="Tren Permintaan AI Bulanan"
          subtitle="Jumlah interaksi AI (Chat, Finance Helper, & Remote MCP) per bulan"
        >
          <Chart
            type="bar"
            height={220}
            data={{
              labels:
                data.monthlyTrendLabels.length > 0 ? data.monthlyTrendLabels : ['Belum ada data'],
              datasets: [
                {
                  label: 'Total Permintaan',
                  data:
                    data.monthlyTrendRequests.length > 0 ? data.monthlyTrendRequests : [0],
                  backgroundColor: 'rgba(14, 165, 233, 0.72)',
                  borderRadius: 6,
                },
              ],
            }}
          />
        </Card>

        <Card
          title="Distribusi Pemakaian per Provider"
          subtitle="Perbandingan jumlah request antar provider aktif (OpenAI, Gemini, dll.)"
        >
          <Chart
            type="doughnut"
            height={220}
            data={{
              labels:
                data.providerLabels.length > 0 ? data.providerLabels : ['Belum ada data'],
              datasets: [
                {
                  data: data.providerRequests.length > 0 ? data.providerRequests : [1],
                  backgroundColor: [
                    '#0ea5e9',
                    '#10b981',
                    '#f59e0b',
                    '#6366f1',
                    '#94a3b8',
                  ],
                },
              ],
            }}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card
          title="Top Admin Pengguna AI"
          subtitle="Rekam jejak akun yang paling sering menggunakan AI"
        >
          {data.topAdmins.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">
              Belum ada aktivitas penggunaan AI.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.topAdmins.map((adm, idx) => (
                <div
                  key={`${adm.admin_id || adm.admin_name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-elevated px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-text-primary">
                      #{idx + 1} {adm.admin_name}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {Number(adm.total_tokens || 0).toLocaleString('id-ID')} token
                    </p>
                  </div>
                  <Badge variant="info">{adm.request_count} req</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="lg:col-span-2">
          <Card
            title="Aktivitas AI Terbaru"
            subtitle="12 interaksi terakhir di seluruh channel (Chat, Finance Helper, MCP)"
            action={
              <Link href="/ai/history" className="text-xs font-medium text-accent hover:underline">
                Lihat Semua
              </Link>
            }
          >
            {data.recentLogs.length === 0 ? (
              <p className="text-xs text-text-muted py-4 text-center">
                Belum ada log interaksi AI.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted">
                      <th className="py-2 pr-3 font-medium">Waktu</th>
                      <th className="py-2 pr-3 font-medium">Admin</th>
                      <th className="py-2 pr-3 font-medium">Provider / Model</th>
                      <th className="py-2 pr-3 font-medium">Kategori</th>
                      <th className="py-2 pr-3 text-right font-medium">Token</th>
                      <th className="py-2 pr-3 text-right font-medium">Latency</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {data.recentLogs.map((log) => {
                      const st = STATUS_BADGE_MAP[log.status] || {
                        variant: 'neutral',
                        label: log.status,
                      };
                      return (
                        <tr key={log.id}>
                          <td className="py-2 pr-3 whitespace-nowrap text-text-muted">
                            {formatDateShort(log.created_at)}
                          </td>
                          <td className="py-2 pr-3 font-medium text-text-primary">
                            {log.admin_name_snapshot}
                          </td>
                          <td className="py-2 pr-3">
                            <span className="font-medium text-text-primary">{log.provider_code}</span>
                            <span className="text-text-muted"> · {log.model_name}</span>
                          </td>
                          <td className="py-2 pr-3 text-text-secondary">{log.category}</td>
                          <td className="py-2 pr-3 text-right font-mono">
                            {Number(log.total_tokens || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono">{log.latency_ms} ms</td>
                          <td className="py-2">
                            <Badge variant={st.variant}>{st.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

'use client';

import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { formatDateTimeWIB } from '@/lib/date';
import { useDashboardMV } from '@/hooks/useDashboardMV';

export function DashboardRefreshBar({
  viewName,
  initialRefreshedAt,
  onRefreshed,
}) {
  const {
    isRefreshing,
    lastRefreshedAt,
    cooldownLeft,
    statusMessage,
    triggerManualRefresh,
  } = useDashboardMV(viewName, initialRefreshedAt, onRefreshed);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface px-3.5 py-2">
      <div className="flex items-center gap-2 text-xs text-text-secondary">
        <Icon name="Database" size={14} className="text-text-muted" />
        <span>
          Diperbarui:{' '}
          <strong className="font-medium text-text-primary">
            {formatDateTimeWIB(lastRefreshedAt)}
          </strong>
        </span>
        {statusMessage && (
          <span className="text-text-muted">· {statusMessage}</span>
        )}
      </div>

      <Button
        variant="secondary"
        size="sm"
        loading={isRefreshing}
        disabled={cooldownLeft > 0}
        onClick={triggerManualRefresh}
      >
        <Icon name="RefreshCw" size={13} />
        <span>
          {cooldownLeft > 0 ? `${cooldownLeft}d` : 'Perbarui'}
        </span>
      </Button>
    </div>
  );
}

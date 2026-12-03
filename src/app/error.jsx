'use client';

import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';

export default function GlobalErrorPage({ reset }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <Card className="max-w-md text-center">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-border-subtle bg-surface-muted text-danger">
          <Icon name="AlertTriangle" size={18} />
        </div>
        <h1 className="text-base font-semibold text-text-primary">Gangguan Pemrosesan</h1>
        <p className="mt-1 text-xs text-text-muted leading-relaxed">
          Permintaan belum dapat diselesaikan. Data transaksi dan jurnal tetap aman.
        </p>
        <div className="mt-4 flex justify-center">
          <Button size="sm" onClick={() => reset()}>
            <Icon name="RefreshCw" size={14} />
            <span>Muat Ulang</span>
          </Button>
        </div>
      </Card>
    </main>
  );
}

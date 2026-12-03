import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';

export default function OfflineFallbackPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <Card className="max-w-md text-center">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-border-subtle bg-surface-muted text-text-secondary">
          <Icon name="WifiOff" size={18} />
        </div>
        <h1 className="text-base font-semibold text-text-primary">Sedang Offline</h1>
        <p className="mt-1 text-xs text-text-muted leading-relaxed">
          Halaman ini belum tersimpan di cache perangkat. Kembali ke Dashboard untuk membaca data lokal WatermelonDB.
        </p>
        <div className="mt-4 flex justify-center">
          <Link href="/">
            <Button size="sm">
              <Icon name="LayoutDashboard" size={14} />
              <span>Dashboard Lokal</span>
            </Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}

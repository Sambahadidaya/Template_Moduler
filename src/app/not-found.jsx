import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <Card className="max-w-md text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-surface-muted text-text-secondary">
          <Icon name="FileText" size={22} />
        </div>
        <h1 className="text-lg font-bold text-text-primary">Halaman Tidak Ditemukan (404)</h1>
        <p className="mt-1.5 text-xs text-text-muted leading-relaxed">
          Rute yang Anda tuju tidak tersedia atau modul terkait sedang dinonaktifkan pada konfigurasi produk.
        </p>
        <div className="mt-5 flex justify-center">
          <Link href="/">
            <Button size="sm">
              <Icon name="ArrowLeft" size={14} />
              <span>Kembali ke Beranda</span>
            </Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}

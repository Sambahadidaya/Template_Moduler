import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { requirePagePermission } from '@security/rbac-guard';
import { getGlobalPublicFormTheme } from '@modules/form/services/slug.service';
import { GlobalFormThemeManager } from '@modules/form/components/FormPageThemeEditor';

export default async function FormThemePage() {
  let guard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form/theme',
    action: 'read',
  });

  if (!guard.authorized) {
    guard = await requirePagePermission({
      moduleId: 'form',
      pagePath: '/form',
      action: 'read',
    });
  }

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const globalTheme = await getGlobalPublicFormTheme();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            Tema & Latar Halaman Formulir Publik
          </h1>
          <p className="text-xs text-text-muted">
            Atur tampilan latar belakang seragam yang otomatis diterapkan ke seluruh formulir publik (/f/[slug])
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/form">
            <Button variant="secondary" size="sm">
              <Icon name="ClipboardList" size={14} />
              <span>Daftar Formulir</span>
            </Button>
          </Link>
          <Link href="/form/builder/new">
            <Button size="sm">
              <Icon name="Plus" size={14} />
              <span>Buat Formulir</span>
            </Button>
          </Link>
        </div>
      </div>

      <GlobalFormThemeManager
        initialThemeConfig={globalTheme.themeConfig}
        initialBgSignedUrl={globalTheme.bgSignedUrl}
        initialBgImagePath={globalTheme.bgImagePath}
      />
    </div>
  );
}

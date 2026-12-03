import { brandConfig } from '@core/branding/brand.config';
import { logoAssets } from '@core/branding/logo-assets';
import { PublicThemeToggle } from '@/components/layout/PublicThemeToggle';
import { getGlobalPublicFormTheme } from '@modules/form/services/slug.service';
import { PublicFormBackground } from '@modules/form/components/PublicFormBackground';

export const dynamic = 'force-dynamic';

export default async function PublicFormLayout({ children }) {
  const globalTheme = await getGlobalPublicFormTheme();

  return (
    <PublicFormBackground
      themeConfig={globalTheme.themeConfig}
      bgImageUrl={globalTheme.bgSignedUrl}
    >
      <div className="px-4 py-8">
        <header className="mx-auto mb-6 flex max-w-2xl items-center justify-between rounded-xl border border-border-subtle bg-surface/95 px-4 py-3 shadow-sm backdrop-blur">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-sidebar-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoAssets.faviconSrc}
                alt={brandConfig.appName}
                className="h-6 w-6 object-contain"
              />
            </span>
            <div>
              <p className="text-sm font-bold text-text-primary">{brandConfig.appName}</p>
              <p className="text-[11px] text-text-muted">{brandConfig.organizationName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-[11px] font-medium text-text-muted">
              Portal Formulir Resmi
            </span>
            <PublicThemeToggle />
          </div>
        </header>

        <main className="mx-auto max-w-2xl">{children}</main>

        <footer className="mx-auto mt-8 max-w-2xl rounded-lg border border-border-subtle bg-surface/90 px-3 py-2 text-center text-[11px] text-text-muted backdrop-blur">
          Data pendaftaran & pembayaran dilindungi enkripsi TLS dan verifikasi berjenjang.
        </footer>
      </div>
    </PublicFormBackground>
  );
}

import { brandConfig } from '@core/branding/brand.config';
import { logoAssets } from '@core/branding/logo-assets';

export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-canvas px-4 py-8">
      <div className="mx-auto flex w-full max-w-md items-center justify-center gap-2.5 pt-4">
        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-sidebar-bg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoAssets.faviconSrc}
            alt={brandConfig.appName}
            className="h-7 w-7 object-contain"
          />
        </span>
        <div>
          <p className="text-sm font-bold text-text-primary">{brandConfig.appName}</p>
          <p className="text-[11px] text-text-muted">{brandConfig.organizationName}</p>
        </div>
      </div>

      <main className="mx-auto my-8 w-full max-w-md">{children}</main>

      <footer className="text-center text-[11px] text-text-muted">
        Proteksi Sesi HttpOnly & Kontrol Akses Berlapis (RLS + RBAC)
      </footer>
    </div>
  );
}

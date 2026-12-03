import { redirect } from 'next/navigation';
import { getSerializableBrandProps } from '@core/branding/brand.config';
import { buildSidebarNavigation } from '@core/modules/navigation';
import { getAuthenticatedAdminProfile } from '@security/rbac-guard';
import { DashboardChromeShell } from '@/components/layout/AppSidebar';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }) {
  const admin = await getAuthenticatedAdminProfile();
  if (!admin) {
    redirect('/login');
  }

  const brand = getSerializableBrandProps();
  const navigationSections = buildSidebarNavigation({ admin });

  return (
    <DashboardChromeShell
      admin={admin}
      brand={brand}
      navigationSections={navigationSections}
    >
      {children}
    </DashboardChromeShell>
  );
}

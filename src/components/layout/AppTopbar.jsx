'use client';

import { useState } from 'react';
import { Icon } from '@ui/Icon';
import { Badge } from '@ui/Badge';
import { Button } from '@ui/Button';
import { SyncIndicatorBadge } from '@/components/feedback/SyncIndicatorBadge';
import { useThemeTokens } from '@/hooks/useThemeTokens';
import { logoutAction } from '@/actions/auth.action';
import { resetLocalDatabaseOnLogout } from '@watermelon/index';

export function AppTopbar({
  isSidebarOpen,
  onToggleSidebar,
  admin,
  brand,
}) {
  const { isDark, toggleTheme } = useThemeTokens();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await resetLocalDatabaseOnLogout();
      await logoutAction();
      // Hard navigation agar Next.js Client Router Cache & memori DOM terhapus total (anti tombol Back)
      window.location.replace('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-topbar-bg px-4 lg:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={isSidebarOpen ? 'Ciutkan navigasi ke ikon' : 'Perluas navigasi'}
          aria-expanded={isSidebarOpen}
          title={isSidebarOpen ? 'Ciutkan ke Ikon' : 'Perluas Menu'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border-strong bg-surface text-text-primary hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <Icon name={isSidebarOpen ? 'PanelLeftClose' : 'Menu'} size={16} />
        </button>

        <div className="hidden sm:block">
          <p className="text-xs font-semibold text-text-primary">
            {brand?.organizationName || 'Manajemen Keuangan & Akuntansi'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <SyncIndicatorBadge />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Ubah tema"
          title={isDark ? 'Mode Terang' : 'Mode Gelap'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-secondary hover:bg-surface-muted hover:text-text-primary transition-colors cursor-pointer"
        >
          <Icon name={isDark ? 'Sun' : 'Moon'} size={15} />
        </button>

        {admin && (
          <div className="hidden md:flex items-center gap-2 rounded-md border border-border-subtle bg-surface px-2.5 py-1">
            <span className="text-xs font-medium text-text-primary">
              @{admin.username || admin.full_name}
            </span>
            <Badge variant={admin.is_superadmin ? 'primary' : 'neutral'}>
              {admin.role_name || (admin.is_superadmin ? 'SUPERADMIN' : 'ADMIN')}
            </Badge>
          </div>
        )}

        <Button
          variant="secondary"
          size="sm"
          loading={loggingOut}
          onClick={handleLogout}
          title="Keluar"
        >
          <Icon name="LogOut" size={14} />
          <span className="hidden sm:inline">Keluar</span>
        </Button>
      </div>
    </header>
  );
}

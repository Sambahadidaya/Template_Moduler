'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@ui/Icon';
import { AppTopbar } from './AppTopbar';
import { SessionGuard } from './SessionGuard';
import { SocialFooterIcons } from './SocialFooterIcons';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { cn } from '@/lib/cn';

const STORAGE_KEY_COLLAPSED_GROUPS = 'wm1_nav_groups_v2';

/**
 * Menentukan tepat SATU rute aktif dengan algoritma Longest-Prefix Match
 * sehingga rute induk (/finance, /accounting, dll.) tidak ikut menyala saat berada di sub-halaman.
 */
function resolveSingleActivePath(pathname, navigationSections) {
  let bestMatch = null;
  for (const section of navigationSections) {
    for (const item of section.items || []) {
      if (item.path === '/') {
        if (pathname === '/') {
          bestMatch = '/';
        }
        continue;
      }
      if (pathname === item.path || pathname.startsWith(`${item.path}/`)) {
        if (!bestMatch || item.path.length > bestMatch.length) {
          bestMatch = item.path;
        }
      }
    }
  }
  return bestMatch;
}

export function AppSidebar({
  isOpen = true,
  onCloseMobile,
  navigationSections = [],
  brand,
}) {
  const pathname = usePathname();
  const activeItemPath = useMemo(
    () => resolveSingleActivePath(pathname, navigationSections),
    [pathname, navigationSections]
  );

  const [openGroups, setOpenGroups] = useState(() => {
    const initial = {};
    for (const sec of navigationSections) {
      initial[sec.id] = true;
    }
    return initial;
  });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY_COLLAPSED_GROUPS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setOpenGroups((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // Abaikan jika penyimpanan lokal dibatasi browser
    }
  }, []);

  // Pastikan grup modul yang memuat halaman aktif otomatis terbuka
  useEffect(() => {
    if (!activeItemPath) return;
    const ownerSection = navigationSections.find((sec) =>
      (sec.items || []).some((it) => it.path === activeItemPath)
    );
    if (ownerSection && ownerSection.id !== 'executive') {
      setOpenGroups((prev) => ({ ...prev, [ownerSection.id]: true }));
    }
  }, [activeItemPath, navigationSections]);

  const toggleGroup = (sectionId) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [sectionId]: !prev[sectionId] };
      try {
        window.localStorage.setItem(STORAGE_KEY_COLLAPSED_GROUPS, JSON.stringify(next));
      } catch {
        // Abaikan
      }
      return next;
    });
  };

  const handleMobileAutoClose = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && onCloseMobile) {
      onCloseMobile();
    }
  };

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-text-primary/35 lg:hidden"
        />
      )}

      <aside
        aria-label="Navigasi Modul Utama"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar-bg text-sidebar-text transition-[width,transform] duration-150 ease-out lg:static lg:z-auto lg:translate-x-0',
          isOpen
            ? 'w-60 translate-x-0'
            : 'w-60 -translate-x-full lg:w-16'
        )}
      >
        {/* Header Brand */}
        <div
          className={cn(
            'flex h-14 shrink-0 items-center border-b border-sidebar-border',
            isOpen ? 'justify-between px-4' : 'justify-center px-2'
          )}
        >
          <Link
            href="/"
            title={brand?.appName || 'WebModuler1'}
            className="flex items-center gap-2.5 overflow-hidden"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-sidebar-border bg-sidebar-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brand?.logoSrc || '/favicon.ico'}
                alt={brand?.appName || 'Logo'}
                className="h-6 w-6 object-contain"
              />
            </span>
            <div className={cn('truncate', !isOpen && 'lg:hidden')}>
              <p className="truncate text-xs font-semibold tracking-tight text-sidebar-text">
                {brand?.appName || 'WebModuler1'}
              </p>
              <p className="truncate text-[10px] text-sidebar-muted">
                {brand?.shortName || 'Enterprise'}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-sidebar-muted hover:bg-sidebar-surface hover:text-sidebar-text lg:hidden cursor-pointer"
          >
            <Icon name="X" size={16} />
          </button>
        </div>

        {/* Area Scroll Independen khusus Sidebar (overscroll-contain agar tidak menggeser halaman utama) */}
        <nav
          className={cn(
            'flex-1 overflow-y-auto overscroll-contain py-3',
            isOpen ? 'px-2.5' : 'px-2 lg:overflow-visible'
          )}
        >
          <ul className="space-y-2">
            {navigationSections.map((section) => {
              const isExecutive = section.id === 'executive';
              const groupExpanded = Boolean(openGroups[section.id]);
              const sectionHasActive = (section.items || []).some(
                (it) => it.path === activeItemPath
              );

              if (isExecutive) {
                const execItem = section.items[0];
                if (!execItem) return null;
                const active = activeItemPath === execItem.path;
                return (
                  <li key={section.id}>
                    <Link
                      href={execItem.path}
                      prefetch
                      onClick={handleMobileAutoClose}
                      title={!isOpen ? execItem.label : undefined}
                      className={cn(
                        'flex items-center rounded-md text-xs transition-colors',
                        isOpen ? 'gap-2.5 px-2.5 py-2' : 'gap-2.5 px-2.5 py-2 lg:justify-center lg:px-0',
                        active
                          ? 'border-l-2 border-accent bg-sidebar-surface font-semibold text-sidebar-text'
                          : 'text-sidebar-muted hover:bg-sidebar-surface hover:text-sidebar-text'
                      )}
                    >
                      <Icon
                        name={execItem.icon}
                        size={16}
                        className={active ? 'text-accent' : ''}
                      />
                      <span className={cn('truncate', !isOpen && 'lg:hidden')}>
                        {execItem.label}
                      </span>
                    </Link>
                  </li>
                );
              }

              return (
                <li
                  key={section.id}
                  className="group/rail relative border-t border-sidebar-border/60 pt-2 first:border-t-0 first:pt-0"
                >
                  {/* Tombol Dropdown Modul (Mode Sidebar Terbuka) */}
                  <button
                    type="button"
                    aria-expanded={groupExpanded}
                    onClick={() => toggleGroup(section.id)}
                    title={!isOpen ? section.title : undefined}
                    className={cn(
                      'flex w-full items-center rounded-md text-left text-xs transition-colors cursor-pointer',
                      isOpen
                        ? 'justify-between px-2.5 py-1.5 font-semibold text-sidebar-text hover:bg-sidebar-surface'
                        : 'justify-between px-2.5 py-1.5 lg:justify-center lg:px-0 lg:py-2 hover:bg-sidebar-surface',
                      sectionHasActive && !isOpen && 'lg:border-l-2 lg:border-accent lg:bg-sidebar-surface'
                    )}
                  >
                    <span className="flex items-center gap-2.5 overflow-hidden">
                      <Icon
                        name={section.icon || 'FolderKanban'}
                        size={16}
                        className={sectionHasActive ? 'text-accent' : 'text-sidebar-muted'}
                      />
                      <span className={cn('truncate', !isOpen && 'lg:hidden')}>
                        {section.title}
                      </span>
                    </span>
                    <Icon
                      name={groupExpanded ? 'ChevronDown' : 'ChevronRight'}
                      size={14}
                      className={cn('text-sidebar-muted shrink-0', !isOpen && 'lg:hidden')}
                    />
                  </button>

                  {/* Submenu Dropdown ul > li saat Sidebar Terbuka */}
                  {groupExpanded && (
                    <ul
                      className={cn(
                        'mt-1 space-y-0.5 border-l border-sidebar-border ml-4 pl-2',
                        !isOpen && 'lg:hidden'
                      )}
                    >
                      {section.items.map((item) => {
                        const active = activeItemPath === item.path;
                        return (
                          <li key={item.path}>
                            <Link
                              href={item.path}
                              prefetch
                              onClick={handleMobileAutoClose}
                              className={cn(
                                'flex items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors',
                                active
                                  ? 'bg-sidebar-surface font-semibold text-sidebar-text border-l-2 border-accent -ml-[9px] pl-[15px]'
                                  : 'text-sidebar-muted hover:bg-sidebar-surface hover:text-sidebar-text'
                              )}
                            >
                              <Icon
                                name={item.icon}
                                size={14}
                                className={active ? 'text-accent' : ''}
                              />
                              <span className="truncate">{item.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {/* Flyout ul > li saat Mode Icon-Rail Desktop (isOpen === false) */}
                  {!isOpen && (
                    <div className="invisible opacity-0 group-hover/rail:visible group-hover/rail:opacity-100 group-focus-within/rail:visible group-focus-within/rail:opacity-100 hidden lg:block absolute left-full top-1 z-50 ml-1.5 w-52 rounded-md border border-border-strong bg-elevated p-1.5 transition-opacity">
                      <p className="border-b border-border-subtle px-2 py-1 text-[11px] font-semibold text-text-primary">
                        {section.title}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {section.items.map((item) => {
                          const active = activeItemPath === item.path;
                          return (
                            <li key={item.path}>
                              <Link
                                href={item.path}
                                prefetch
                                className={cn(
                                  'flex items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors',
                                  active
                                    ? 'bg-surface-muted font-semibold text-text-primary border-l-2 border-accent'
                                    : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                                )}
                              >
                                <Icon
                                  name={item.icon}
                                  size={14}
                                  className={active ? 'text-accent' : ''}
                                />
                                <span className="truncate">{item.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <footer
          className={cn(
            'shrink-0 border-t border-sidebar-border py-2.5',
            isOpen ? 'px-4' : 'px-2 lg:text-center'
          )}
        >
          {isOpen ? (
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-sidebar-muted">v{brand?.version || '1.0.0'}</span>
              <SocialFooterIcons links={brand?.socialLinks} />
            </div>
          ) : (
            <span className="text-[10px] font-mono text-sidebar-muted">v1</span>
          )}
        </footer>
      </aside>
    </>
  );
}

/**
 * Shell Dashboard dengan Isolasi Scroll Ketat (h-dvh overflow-hidden):
 * - Scroll di area halaman utama (<main>) TIDAK menggeser Sidebar maupun Topbar.
 * - Scroll di area menu Sidebar (<nav>) TIDAK menggeser halaman utama.
 */
export function DashboardChromeShell({
  admin,
  brand,
  navigationSections = [],
  children,
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-text-primary">
      <SessionGuard />
      <AppSidebar
        isOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
        navigationSections={navigationSections}
        brand={brand}
      />

      <div className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden">
        <OfflineBanner />
        <AppTopbar
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          admin={admin}
          brand={brand}
        />
        <main className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

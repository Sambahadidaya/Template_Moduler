'use client';

import { Icon } from '@ui/Icon';
import { useThemeTokens } from '@/hooks/useThemeTokens';

export function PublicThemeToggle() {
  const { isDark, toggleTheme } = useThemeTokens();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
      title={isDark ? 'Mode Terang' : 'Mode Gelap'}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-xs font-medium text-text-secondary hover:bg-surface-muted hover:text-text-primary transition-colors cursor-pointer"
    >
      <Icon name={isDark ? 'Sun' : 'Moon'} size={14} />
      <span>{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}

'use client';

import { useTheme } from 'next-themes';
import { getThemePalette, THEME_DEFAULT_MODE } from '@core/theme/theme';

export function useThemeTokens() {
  const { resolvedTheme, setTheme } = useTheme();
  const activeMode = resolvedTheme === 'dark' ? 'dark' : THEME_DEFAULT_MODE;
  const palette = getThemePalette(activeMode);

  const toggleTheme = () => {
    setTheme(activeMode === 'dark' ? 'light' : 'dark');
  };

  return {
    mode: activeMode,
    isDark: activeMode === 'dark',
    palette,
    setTheme,
    toggleTheme,
  };
}

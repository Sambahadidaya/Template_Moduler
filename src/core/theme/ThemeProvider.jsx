'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { THEME_DEFAULT_MODE } from './theme';
import styles from './theme.module.css';

export function ThemeProvider({ children, defaultTheme = THEME_DEFAULT_MODE }) {
  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme={defaultTheme}
      enableSystem={false}
      disableTransitionOnChange={false}
    >
      <div className={styles.themeRoot}>{children}</div>
    </NextThemesProvider>
  );
}

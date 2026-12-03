import { themeTokens } from './theme';

const TOKEN_TO_CSS_VAR = {
  canvas: '--color-canvas',
  surface: '--color-surface',
  surfaceMuted: '--color-surface-muted',
  elevated: '--color-elevated',
  sidebarBg: '--color-sidebar-bg',
  sidebarSurface: '--color-sidebar-surface',
  sidebarText: '--color-sidebar-text',
  sidebarMuted: '--color-sidebar-muted',
  sidebarBorder: '--color-sidebar-border',
  topbarBg: '--color-topbar-bg',
  borderSubtle: '--color-border-subtle',
  borderStrong: '--color-border-strong',
  textPrimary: '--color-text-primary',
  textSecondary: '--color-text-secondary',
  textMuted: '--color-text-muted',
  textInverse: '--color-text-inverse',
  accent: '--color-accent',
  accentHover: '--color-accent-hover',
  accentContrast: '--color-accent-contrast',
  danger: '--color-danger',
  dangerBorder: '--color-danger-border',
  chartPrimary: '--color-chart-primary',
  chartSecondary: '--color-chart-secondary',
  chartTertiary: '--color-chart-tertiary',
  chartQuaternary: '--color-chart-quaternary',
  chartGrid: '--color-chart-grid',
};

export function buildCssVariablesMap(mode = 'light') {
  const palette = mode === 'dark' ? themeTokens.dark : themeTokens.light;
  const vars = {};
  for (const [key, cssVar] of Object.entries(TOKEN_TO_CSS_VAR)) {
    if (palette[key]) {
      vars[cssVar] = palette[key];
    }
  }
  return vars;
}

export function buildInlineThemeStylesheet() {
  const lightEntries = Object.entries(buildCssVariablesMap('light'))
    .map(([k, v]) => `${k}:${v};`)
    .join('');
  const darkEntries = Object.entries(buildCssVariablesMap('dark'))
    .map(([k, v]) => `${k}:${v};`)
    .join('');

  return `:root{${lightEntries}}[data-theme="dark"]{${darkEntries}}`;
}

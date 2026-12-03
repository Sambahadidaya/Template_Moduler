import { brandConfig } from '@core/branding/brand.config';
import { logoAssets } from '@core/branding/logo-assets';
import { themeTokens } from '@core/theme/theme';

export default function manifest() {
  return {
    name: brandConfig.appName,
    short_name: brandConfig.shortName,
    description: brandConfig.description,
    start_url: '/',
    display: 'standalone',
    background_color: themeTokens.light.canvas,
    theme_color: themeTokens.light.sidebarBg,
    icons: logoAssets.pwaIcons,
  };
}

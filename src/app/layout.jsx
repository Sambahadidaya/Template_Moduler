import './globals.css';
import {
  Archivo,
  Lato,
  Merriweather,
  Montserrat,
  Playfair_Display,
  Poppins,
  Roboto,
} from 'next/font/google';
import { brandConfig } from '@core/branding/brand.config';
import { logoAssets } from '@core/branding/logo-assets';
import { THEME_DEFAULT_MODE } from '@core/theme/theme';
import { ThemeProvider } from '@core/theme/ThemeProvider';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-poppins',
  display: 'swap',
});

const lato = Lato({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-lato',
  display: 'swap',
});

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-roboto',
  display: 'swap',
});

const akzidenzFallback = Archivo({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-akzidenz',
  display: 'swap',
});

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-montserrat',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-playfair',
  display: 'swap',
});

const merriweather = Merriweather({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-merriweather',
  display: 'swap',
});

const FONT_VARIABLES_CLASS = [
  poppins.variable,
  lato.variable,
  roboto.variable,
  akzidenzFallback.variable,
  montserrat.variable,
  playfair.variable,
  merriweather.variable,
].join(' ');

export const metadata = {
  title: {
    default: brandConfig.seo.defaultTitle,
    template: brandConfig.seo.titleTemplate,
  },
  description: brandConfig.description,
  applicationName: brandConfig.appName,
  manifest: '/manifest.webmanifest',
  icons: {
    icon: logoAssets.faviconSrc,
    shortcut: logoAssets.faviconSrc,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang={brandConfig.locale} className={FONT_VARIABLES_CLASS} suppressHydrationWarning>
      <body className="min-h-screen bg-canvas text-text-primary antialiased">
        <ThemeProvider defaultTheme={THEME_DEFAULT_MODE}>{children}</ThemeProvider>
      </body>
    </html>
  );
}

/**
 * SUMBER TUNGGAL WARNA (MONOKROM HITAM-PUTIH NETRAL + <= 5% AKSEN BIRU TUNGGAL)
 * Prinsip Desain:
 *   - 95% Hitam, Putih, dan Abu Netral Murni (tanpa bias biru pada latar/teks)
 *   - <= 5% Aksen Biru Tunggal (hanya tombol primer, indikator aktif tipis, fokus input, seri utama grafik)
 *   - DILARANG memakai latar div biru muda; merah hanya untuk pesan error / status ditolak.
 */
export const THEME_DEFAULT_MODE = 'light';

export const themeTokens = {
  light: {
    canvas: '#FAFAFA',
    surface: '#FFFFFF',
    surfaceMuted: '#F4F4F5',
    elevated: '#FFFFFF',

    sidebarBg: '#FFFFFF',
    sidebarSurface: '#F4F4F5',
    sidebarText: '#18181B',
    sidebarMuted: '#71717A',
    sidebarBorder: '#E4E4E7',
    topbarBg: '#FFFFFF',

    borderSubtle: '#E4E4E7',
    borderStrong: '#D4D4D8',

    textPrimary: '#09090B',
    textSecondary: '#3F3F46',
    textMuted: '#71717A',
    textInverse: '#FFFFFF',

    // Satu-satunya aksen berwarna (<= 5% pemakaian)
    accent: '#f7ce5e',
    accentHover: '#ffcb3cff',
    accentContrast: '#FFFFFF',

    // Merah hanya untuk error validasi & penolakan
    danger: '#DC2626',
    dangerBorder: '#E4E4E7',

    // Seri Grafik: 1 Biru Aksen + Abu Monokrom Bertingkat
    chartPrimary: '#1D4ED8',
    chartSecondary: '#27272A',
    chartTertiary: '#71717A',
    chartQuaternary: '#D4D4D8',
    chartGrid: '#E4E4E7',
  },
  dark: {
    canvas: '#09090B',
    surface: '#111113',
    surfaceMuted: '#18181B',
    elevated: '#18181B',

    sidebarBg: '#0C0C0E',
    sidebarSurface: '#18181B',
    sidebarText: '#F4F4F5',
    sidebarMuted: '#A1A1AA',
    sidebarBorder: '#27272A',
    topbarBg: '#111113',

    borderSubtle: '#27272A',
    borderStrong: '#3F3F46',

    textPrimary: '#FAFAFA',
    textSecondary: '#D4D4D8',
    textMuted: '#A1A1AA',
    textInverse: '#09090B',

    // Satu-satunya aksen berwarna (<= 5% pemakaian)
    accent: '#2563EB',
    accentHover: '#1D4ED8',
    accentContrast: '#FFFFFF',

    danger: '#EF4444',
    dangerBorder: '#3F3F46',

    // Seri Grafik: 1 Biru Aksen + Abu Monokrom Bertingkat
    chartPrimary: '#3B82F6',
    chartSecondary: '#E4E4E7',
    chartTertiary: '#71717A',
    chartQuaternary: '#3F3F46',
    chartGrid: '#27272A',
  },
};

export function getThemePalette(mode = THEME_DEFAULT_MODE) {
  return mode === 'dark' ? themeTokens.dark : themeTokens.light;
}

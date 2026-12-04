'use client';

import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';

export const AI_CONFIG_SECTIONS = [
  {
    id: 'route',
    title: 'Config Route & Integrasi',
    shortLabel: 'Route',
    icon: 'Route',
    description:
      'Atur aktivasi AI di halaman Finance (input transaksi cepat), izin query data modul dari Chat (berbasis RBAC), dan sakelar Remote MCP.',
  },
  {
    id: 'ai',
    title: 'Config AI & Prompt',
    shortLabel: 'Config AI',
    icon: 'Bot',
    description:
      'Kelola System Prompt, prompt parser Finance, batas karakter input & output, bahasa input/output, gaya jawaban, serta pesan penolakan akses.',
  },
  {
    id: 'provider',
    title: 'Config Provider & Model',
    shortLabel: 'Provider',
    icon: 'Cpu',
    description:
      'Gabungkan OpenAI, Google Gemini, Anthropic, atau OpenAI-Compatible, atur urutan failover provider, pilih model, dan parameter spesifik provider.',
  },
  {
    id: 'apikey',
    title: 'Config API Key & Multi-Akun',
    shortLabel: 'API Key',
    icon: 'KeyRound',
    description:
      'Daftarkan banyak akun API Key per provider (mis. OpenAI #1 & #2, Gemini #1 & #2), atur urutan failover otomatis saat kuota habis, dan uji koneksi.',
  },
  {
    id: 'faqdata',
    title: 'Config FAQ & Data Mentah',
    shortLabel: 'FAQ / Data',
    icon: 'BookOpen',
    description:
      'Sediakan basis pengetahuan internal, SOP, FAQ, atau data mentah (teks/JSON) sebagai referensi jawaban AI yang akurat.',
  },
  {
    id: 'advanced',
    title: 'Config Advanced & Keamanan',
    shortLabel: 'Advanced',
    icon: 'SlidersHorizontal',
    description:
      'Atur rate_limit_per_menit, timeout, cooldown failover, context window, retensi log, serta lapisan keamanan Anti-Prompt Injection & Output Redaction.',
  },
  {
    id: 'mcp',
    title: 'Config MCP (Remote AI)',
    shortLabel: 'Remote MCP',
    icon: 'Plug',
    description:
      'Hubungkan akun admin ini secara remote ke ChatGPT, Claude, atau Gemini melalui endpoint MCP berproteksi Personal Access Token & RBAC.',
  },
];

export function AiConfigSelectorGrid({
  settings,
  providers = [],
  apiKeys = [],
  faqs = [],
  mcpTokens = [],
  onSelectSection,
}) {
  const activeProviders = providers.filter((p) => p.is_enabled).length;
  const activeKeys = apiKeys.filter((k) => k.is_active).length;
  const activeFaqs = faqs.filter((f) => f.is_active).length;
  const activeTokens = mcpTokens.filter((t) => t.is_active).length;

  const badgeBySection = {
    route: settings?.route_finance_helper_enabled ? 'Finance Helper Aktif' : 'Standar',
    ai: `Max ${settings?.max_input_chars || 4000} / ${settings?.max_output_chars || 8000} kar`,
    provider: `${activeProviders} Provider Aktif`,
    apikey: `${activeKeys} Akun Aktif`,
    faqdata: `${activeFaqs} Entri Aktif`,
    advanced: `${settings?.rate_limit_per_minute || 20} req/mnt · Guard ${
      settings?.enable_prompt_guard ? 'ON' : 'OFF'
    }`,
    mcp: settings?.route_mcp_enabled
      ? `Aktif · ${activeTokens} Token`
      : 'Nonaktif',
  };

  return (
    <div className="space-y-4">
      <Card
        title="Pilih Kategori Konfigurasi AI"
        subtitle="Pilih salah satu modul konfigurasi di bawah ini. Pengaturan dipisahkan agar manajemen multi-provider, multi-akun, keamanan, dan MCP tetap rapi."
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {AI_CONFIG_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => onSelectSection(sec.id)}
              className="group flex flex-col justify-between rounded-lg border border-border-subtle bg-surface-elevated p-4 text-left transition-all hover:border-accent hover:bg-surface-muted/60 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-2.5 text-accent transition-colors group-hover:border-accent/40">
                    <Icon name={sec.icon} size={18} />
                  </div>
                  <Badge variant="neutral">{badgeBySection[sec.id]}</Badge>
                </div>

                <h3 className="mt-3 text-sm font-semibold text-text-primary group-hover:text-accent">
                  {sec.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
                  {sec.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs font-medium text-accent">
                <span>Buka Pengaturan</span>
                <Icon name="ArrowRight" size={14} />
              </div>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}

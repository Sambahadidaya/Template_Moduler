import { defineModuleManifest } from '@core/modules/manifest';

export const aiManifest = defineModuleManifest({
  id: 'ai',
  name: 'AI Assistant',
  shortDescription:
    'Asisten AI multi-provider (OpenAI, Gemini, Anthropic), chatbot berbasis RBAC, riwayat analitik token, dan integrasi Remote MCP.',
  basePath: '/ai',
  icon: 'Bot',
  order: 5,
  routes: [
    { path: '/ai', label: 'Dashboard AI', icon: 'LayoutDashboard' },
    { path: '/ai/chat', label: 'Chat AI', icon: 'MessageSquare' },
    { path: '/ai/history', label: 'Riwayat & Analitik', icon: 'History' },
    { path: '/ai/config', label: 'Konfigurasi AI', icon: 'SlidersHorizontal' },
  ],
});

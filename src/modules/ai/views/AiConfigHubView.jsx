'use client';

import { useState } from 'react';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import {
  AI_CONFIG_SECTIONS,
  AiConfigSelectorGrid,
} from '../components/AiConfigSelectorGrid';
import { RouteConfigPanel } from '../components/config-panels/RouteConfigPanel';
import { AiBehaviorConfigPanel } from '../components/config-panels/AiBehaviorConfigPanel';
import { ProviderConfigPanel } from '../components/config-panels/ProviderConfigPanel';
import { ApiKeyConfigPanel } from '../components/config-panels/ApiKeyConfigPanel';
import { FaqDataConfigPanel } from '../components/config-panels/FaqDataConfigPanel';
import { AdvancedConfigPanel } from '../components/config-panels/AdvancedConfigPanel';
import { McpConfigPanel } from '../components/config-panels/McpConfigPanel';

export function AiConfigHubView({
  initialSettings,
  initialProviders = [],
  initialApiKeys = [],
  initialFaqs = [],
  initialMcpTokens = [],
  appBaseUrl = '',
}) {
  // Null = tampilkan div kartu pilihan awal (seperti pola Form Builder)
  const [selectedSection, setSelectedSection] = useState(null);
  const [settings, setSettings] = useState(initialSettings);
  const [providers, setProviders] = useState(initialProviders);
  const [apiKeys, setApiKeys] = useState(initialApiKeys);
  const [faqs, setFaqs] = useState(initialFaqs);
  const [mcpTokens, setMcpTokens] = useState(initialMcpTokens);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const notify = (type, title, message) => {
    setToast({ open: true, type, title, message });
  };

  const activeMeta = AI_CONFIG_SECTIONS.find((s) => s.id === selectedSection) || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            {activeMeta ? activeMeta.title : 'Konfigurasi AI Assistant'}
          </h1>
          <p className="text-xs text-text-muted">
            {activeMeta
              ? activeMeta.description
              : 'Kelola Route, System Prompt, Multi-Provider, Multi-Akun API Key, FAQ/Data Mentah, Keamanan Advanced, dan Remote MCP.'}
          </p>
        </div>

        {selectedSection && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="rounded-md border border-border-strong bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary focus:border-accent focus:outline-none"
            >
              {AI_CONFIG_SECTIONS.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.title}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedSection(null)}
            >
              <Icon name="ArrowLeft" size={14} />
              <span>Semua Pilihan</span>
            </Button>
          </div>
        )}
      </div>

      {!selectedSection && (
        <AiConfigSelectorGrid
          settings={settings}
          providers={providers}
          apiKeys={apiKeys}
          faqs={faqs}
          mcpTokens={mcpTokens}
          onSelectSection={setSelectedSection}
        />
      )}

      {selectedSection === 'route' && (
        <RouteConfigPanel
          initialSettings={settings}
          onSaved={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onNotify={notify}
        />
      )}

      {selectedSection === 'ai' && (
        <AiBehaviorConfigPanel
          initialSettings={settings}
          onSaved={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onNotify={notify}
        />
      )}

      {selectedSection === 'provider' && (
        <ProviderConfigPanel
          providers={providers}
          onProvidersChange={setProviders}
          onNotify={notify}
        />
      )}

      {selectedSection === 'apikey' && (
        <ApiKeyConfigPanel
          providers={providers}
          apiKeys={apiKeys}
          onApiKeysChange={setApiKeys}
          onNotify={notify}
        />
      )}

      {selectedSection === 'faqdata' && (
        <FaqDataConfigPanel
          faqs={faqs}
          onFaqsChange={setFaqs}
          onNotify={notify}
        />
      )}

      {selectedSection === 'advanced' && (
        <AdvancedConfigPanel
          initialSettings={settings}
          onSaved={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onNotify={notify}
        />
      )}

      {selectedSection === 'mcp' && (
        <McpConfigPanel
          settings={settings}
          mcpTokens={mcpTokens}
          appBaseUrl={appBaseUrl}
          onTokensChange={setMcpTokens}
          onNotify={notify}
        />
      )}

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((p) => ({ ...p, open: false }))}
      />
    </div>
  );
}

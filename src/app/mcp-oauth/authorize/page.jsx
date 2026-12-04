import { Card } from '@ui/Card';
import { getAuthenticatedAdminProfile } from '@security/rbac-guard';
import { isModuleEnabled } from '@core/modules/registry';
import { getAiSettings } from '@modules/ai/services/ai-config.service';
import { MCP_TOOLS_CATALOG } from '@modules/ai/services/mcp-server.service';
import { hasModuleReadAccess } from '@modules/ai/engines/data-query-resolver';
import { validateOAuthRedirectUri } from '@modules/ai/services/mcp-oauth.service';
import { McpOAuthConsentCard } from '@modules/ai/components/McpOAuthConsentCard';

export default async function McpOAuthAuthorizePage({ searchParams }) {
  const params = (await searchParams) || {};
  const clientId = String(params.client_id || '');
  const redirectUri = String(params.redirect_uri || '');
  const state = String(params.state || '');
  const codeChallenge = String(params.code_challenge || '');
  const codeChallengeMethod = String(params.code_challenge_method || 'S256');
  const scope = String(params.scope || 'mcp:read');

  if (!isModuleEnabled('ai')) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6">
        <Card title="Modul AI Nonaktif">
          <p className="text-xs text-danger">Modul AI Assistant sedang dinonaktifkan.</p>
        </Card>
      </main>
    );
  }

  const [settings, admin] = await Promise.all([
    getAiSettings(),
    getAuthenticatedAdminProfile(),
  ]);

  if (!settings.route_mcp_enabled) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6">
        <Card title="Remote MCP Nonaktif">
          <p className="text-xs text-danger">
            Aktifkan sakelar Remote MCP Server di /ai/config → Config Route terlebih dahulu.
          </p>
        </Card>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6">
        <Card title="Autentikasi Diperlukan">
          <p className="text-xs text-danger">Silakan login terlebih dahulu.</p>
        </Card>
      </main>
    );
  }

  const uriCheck = validateOAuthRedirectUri(redirectUri);
  if (!clientId || !uriCheck.valid) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-6">
        <Card title="Permintaan OAuth MCP Tidak Valid">
          <p className="text-xs text-danger">
            {!clientId ? 'Parameter client_id wajib diisi.' : uriCheck.reason}
          </p>
        </Card>
      </main>
    );
  }

  const visibleTools = MCP_TOOLS_CATALOG.filter((t) => {
    if (!t.requiredModule) return true;
    return hasModuleReadAccess(admin, t.requiredModule);
  }).map(({ name, description }) => ({ name, description }));

  let inferredClientName = 'MCP Web Client';
  try {
    const host = new URL(uriCheck.normalizedUri).hostname.toLowerCase();
    if (host.includes('google') || host.includes('gemini')) inferredClientName = 'Google Gemini';
    else if (host.includes('openai') || host.includes('chatgpt')) inferredClientName = 'ChatGPT';
    else if (host.includes('claude') || host.includes('anthropic')) inferredClientName = 'Claude';
    else inferredClientName = host;
  } catch {
    // Biarkan default
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center p-6">
      <div className="w-full">
        <McpOAuthConsentCard
          adminName={admin.full_name || admin.username}
          adminRole={admin.role_name || (admin.is_superadmin ? 'Superadmin' : 'Admin')}
          clientId={clientId}
          clientName={inferredClientName}
          redirectUri={uriCheck.normalizedUri}
          state={state}
          codeChallenge={codeChallenge}
          codeChallengeMethod={codeChallengeMethod}
          scope={scope}
          availableTools={visibleTools}
        />
      </div>
    </main>
  );
}

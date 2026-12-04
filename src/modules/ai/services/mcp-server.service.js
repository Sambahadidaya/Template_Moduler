import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { sha256Hex } from '@security/encryption';
import { isModuleEnabled } from '@core/modules/registry';
import { getAiSettings } from './ai-config.service';
import {
  extractDateRangeFromQuery,
  hasModuleReadAccess,
  queryAccountingContextData,
  queryFinanceContextData,
  queryFormContextData,
} from '../engines/data-query-resolver';
import { findRelevantFaqContext } from '../engines/faq-matcher';
import { recordAiUsageLog } from '../engines/ai-orchestrator';
import { enforceAiRateLimit } from '../security/ai-guard';

export const MCP_PROTOCOL_VERSION = '2025-03-26';

export const MCP_TOOLS_CATALOG = [
  {
    name: 'get_finance_summary',
    description:
      'Mengambil ringkasan pemasukan, pengeluaran, net cashflow, dan jumlah transaksi pending untuk tanggal/periode tertentu (wajib izin baca modul Finance).',
    requiredModule: 'finance',
    inputSchema: {
      type: 'object',
      properties: {
        date_query: {
          type: 'string',
          description: 'Contoh: "hari ini", "tanggal 1", "2026-04-01", atau "bulan ini"',
        },
      },
    },
  },
  {
    name: 'list_finance_transactions',
    description:
      'Menampilkan daftar transaksi kas masuk & keluar terbaru pada periode tertentu (wajib izin baca modul Finance).',
    requiredModule: 'finance',
    inputSchema: {
      type: 'object',
      properties: {
        date_query: {
          type: 'string',
          description: 'Contoh: "bulan ini", "tanggal 1", atau "2026-04-01"',
        },
      },
    },
  },
  {
    name: 'get_accounting_summary',
    description:
      'Mengambil ringkasan jumlah COA dan daftar jurnal akuntansi terbaru (wajib izin baca modul Accounting).',
    requiredModule: 'accounting',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'list_forms_summary',
    description:
      'Menampilkan daftar formulir publik, status publish, dan total responden (wajib izin baca modul Form).',
    requiredModule: 'form',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'search_faq_knowledge',
    description:
      'Mencari informasi SOP, FAQ, dan data mentah internal perusahaan berdasarkan kata kunci.',
    requiredModule: null,
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Kata kunci pertanyaan atau topik yang dicari',
        },
      },
      required: ['query'],
    },
  },
];

/**
 * Memverifikasi Bearer Personal Access Token (PAT) Remote MCP dan memuat profil RBAC pemilik token.
 */
export async function authenticateMcpBearerToken(authHeader = '') {
  if (!isModuleEnabled('ai')) {
    return { ok: false, status: 503, error: 'Modul AI Assistant sedang dinonaktifkan.' };
  }

  const settings = await getAiSettings();
  if (!settings.route_mcp_enabled) {
    return {
      ok: false,
      status: 503,
      error: 'Endpoint Remote MCP sedang dinonaktifkan pada Konfigurasi Route AI.',
    };
  }

  const rawHeader = String(authHeader || '').trim();
  if (!rawHeader.toLowerCase().startsWith('bearer ')) {
    return { ok: false, status: 401, error: 'Header Authorization Bearer token diperlukan.' };
  }

  const rawToken = rawHeader.slice(7).trim();
  if (!rawToken || !rawToken.startsWith('wbmcp_')) {
    return { ok: false, status: 401, error: 'Format MCP Personal Access Token tidak valid.' };
  }

  const providedHash = sha256Hex(rawToken);
  const supabaseAdmin = createSupabaseAdminClient();

  const { data: tokenRow, error: tokenErr } = await supabaseAdmin
    .from('ai_mcp_tokens')
    .select('*')
    .eq('token_hash', providedHash)
    .eq('is_active', true)
    .maybeSingle();

  if (tokenErr || !tokenRow) {
    return { ok: false, status: 401, error: 'MCP Token tidak valid atau telah dicabut.' };
  }

  // Constant-time verification
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(String(tokenRow.token_hash || ''), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: 'Verifikasi token gagal.' };
  }

  if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() < Date.now()) {
    return { ok: false, status: 401, error: 'MCP Token telah kedaluwarsa.' };
  }

  const { data: adminRow } = await supabaseAdmin
    .from('admins')
    .select(
      'id, username, email, full_name, role_name, is_superadmin, is_active, admin_module_permissions(module_id, role_level), admin_page_acl(module_id, page_path, can_read, can_write, can_edit, can_delete, can_approve)'
    )
    .eq('id', tokenRow.admin_id)
    .maybeSingle();

  if (!adminRow || !adminRow.is_active) {
    return { ok: false, status: 403, error: 'Akun admin pemilik token tidak aktif.' };
  }

  const admin = {
    id: adminRow.id,
    username: adminRow.username,
    email: adminRow.email,
    full_name: adminRow.full_name,
    role_name: adminRow.role_name,
    is_superadmin: Boolean(adminRow.is_superadmin),
    is_active: Boolean(adminRow.is_active),
    module_permissions: adminRow.admin_module_permissions || [],
    page_acl: adminRow.admin_page_acl || [],
  };

  // Rate limit per admin
  const rateCheck = await enforceAiRateLimit(admin.id, settings);
  if (!rateCheck.allowed) {
    return { ok: false, status: 429, error: rateCheck.reason };
  }

  // Update telemetri token non-blocking
  supabaseAdmin
    .from('ai_mcp_tokens')
    .update({
      last_used_at: new Date().toISOString(),
      usage_count: Number(tokenRow.usage_count || 0) + 1,
    })
    .eq('id', tokenRow.id)
    .then(() => {})
    .catch(() => {});

  return {
    ok: true,
    admin,
    tokenRow,
    settings,
  };
}

/**
 * Menangani payload JSON-RPC 2.0 MCP (initialize, tools/list, tools/call).
 */
export async function handleMcpJsonRpcRequest({ rpcBody, admin, tokenRow, settings }) {
  const startedAt = Date.now();
  const id = rpcBody?.id ?? null;
  const method = String(rpcBody?.method || '');
  const params = rpcBody?.params || {};

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'webmoduler1-mcp-server',
          version: '1.0.0',
        },
      },
    };
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return {
      jsonrpc: '2.0',
      id,
      result: {},
    };
  }

  const allowedSet = new Set(
    Array.isArray(tokenRow.allowed_tools) ? tokenRow.allowed_tools : []
  );

  if (method === 'tools/list') {
    const visibleTools = MCP_TOOLS_CATALOG.filter((tool) => {
      if (!allowedSet.has(tool.name)) return false;
      if (tool.requiredModule && !hasModuleReadAccess(admin, tool.requiredModule)) {
        return false;
      }
      return true;
    }).map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    }));

    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: visibleTools,
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = String(params?.name || '');
    const args = params?.arguments || {};
    const toolMeta = MCP_TOOLS_CATALOG.find((t) => t.name === toolName);

    if (!toolMeta || !allowedSet.has(toolName)) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32601,
          message: `Tool "${toolName}" tidak ditemukan atau tidak diizinkan untuk token ini.`,
        },
      };
    }

    if (toolMeta.requiredModule && !hasModuleReadAccess(admin, toolMeta.requiredModule)) {
      const deniedMsg =
        settings.unauthorized_data_message || 'Anda tidak memiliki akses ke data tersebut.';
      await recordAiUsageLog({
        adminId: admin.id,
        adminName: admin.full_name || admin.username,
        sourceChannel: 'mcp',
        category: 'mcp_tool',
        providerCode: 'mcp',
        modelName: toolName,
        accountLabel: tokenRow.token_name,
        questionText: JSON.stringify({ tool: toolName, args }),
        answerText: deniedMsg,
        processingMs: Date.now() - startedAt,
        status: 'unauthorized_data',
        securityFlags: ['mcp_rbac_denied'],
      });

      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: deniedMsg }],
        },
      };
    }

    let resultData;
    try {
      if (toolName === 'get_finance_summary' || toolName === 'list_finance_transactions') {
        const range = extractDateRangeFromQuery(String(args.date_query || 'bulan ini'));
        const fin = await queryFinanceContextData(range);
        resultData =
          toolName === 'get_finance_summary'
            ? { period: fin.period, summary: fin.summary }
            : fin;
      } else if (toolName === 'get_accounting_summary') {
        resultData = await queryAccountingContextData();
      } else if (toolName === 'list_forms_summary') {
        resultData = await queryFormContextData();
      } else if (toolName === 'search_faq_knowledge') {
        const faq = await findRelevantFaqContext(String(args.query || ''), 5);
        resultData = {
          matched_count: faq.matchedCount,
          matched_titles: faq.matchedTitles,
          content: faq.contextText || 'Tidak ditemukan data FAQ yang cocok.',
        };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Gagal mengeksekusi tool: ${err?.message || 'Error'}` }],
        },
      };
    }

    const answerJson = JSON.stringify(resultData, null, 2);
    await recordAiUsageLog({
      adminId: admin.id,
      adminName: admin.full_name || admin.username,
      sourceChannel: 'mcp',
      category: 'mcp_tool',
      providerCode: 'mcp',
      modelName: toolName,
      accountLabel: tokenRow.token_name,
      questionText: JSON.stringify({ tool: toolName, args }),
      answerText: answerJson.slice(0, 4000),
      processingMs: Date.now() - startedAt,
      status: 'success',
    });

    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: answerJson }],
      },
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: {
      code: -32601,
      message: `Method MCP tidak didukung: ${method}`,
    },
  };
}

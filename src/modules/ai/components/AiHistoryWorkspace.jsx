'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Modal } from '@ui/Modal';
import { ExportMenu } from '@ui/ExportMenu';
import { Toast } from '@ui/Toast';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import { formatDateShort, formatDateTimeWIB } from '@/lib/date';
import {
  filterAiHistoryAction,
  previewPurgeAiHistoryAction,
  purgeOldAiHistoryAction,
} from '../actions/ai-history.action';

const BASE_PURGE_DAY_PRESETS = [1, 7, 14, 30, 60, 90, 180, 365];

const PURGE_OPERATOR_OPTIONS = [
  {
    value: 'older_than',
    symbol: '>',
    title: 'Lebih Lama Dari (>)',
    desc: 'Hapus log yang umurnya lebih tua dari X hari',
  },
  {
    value: 'newer_than',
    symbol: '<',
    title: 'Kurang Dari (<)',
    desc: 'Hapus log yang dibuat dalam X hari terakhir',
  },
  {
    value: 'all',
    symbol: '*',
    title: 'Semua Riwayat',
    desc: 'Kosongkan seluruh catatan riwayat AI',
  },
];

const STATUS_META = {
  success: { variant: 'success', label: 'Sukses' },
  failover_recovered: { variant: 'info', label: 'Failover OK' },
  failed: { variant: 'danger', label: 'Gagal' },
  rate_limited: { variant: 'warning', label: 'Rate Limit' },
  unauthorized_data: { variant: 'warning', label: 'RBAC Ditolak' },
  security_blocked: { variant: 'danger', label: 'Guard Blokir' },
};

export function AiHistoryWorkspace({
  initialLogs = [],
  initialProviderSummaries = [],
  initialAdminLeaderboard = [],
  canDeleteHistory = false,
  retentionDays = 90,
}) {
  const [logs, setLogs] = useState(initialLogs);
  const [providerSummaries, setProviderSummaries] = useState(initialProviderSummaries);
  const [adminLeaderboard, setAdminLeaderboard] = useState(initialAdminLeaderboard);
  const [filters, setFilters] = useState({
    provider_code: 'all',
    status: 'all',
    category: 'all',
    admin_id: 'all',
    search: '',
    date_from: '',
    date_to: '',
  });
  const [loading, setLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeOperator, setPurgeOperator] = useState('older_than');
  const [purgeDaysInput, setPurgeDaysInput] = useState(String(retentionDays || 90));
  const [purgePreview, setPurgePreview] = useState({
    key: '',
    count: null,
    cutoffIso: null,
    error: '',
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const dayPresets = useMemo(() => {
    const parsedRetention = Number(retentionDays || 90);
    const set = new Set(BASE_PURGE_DAY_PRESETS);
    if (Number.isInteger(parsedRetention) && parsedRetention >= 1 && parsedRetention <= 3650) {
      set.add(parsedRetention);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [retentionDays]);

  const parsedPurgeDays = Number(purgeDaysInput);
  const isPurgeDaysValid =
    purgeOperator === 'all' ||
    (Number.isInteger(parsedPurgeDays) && parsedPurgeDays >= 1 && parsedPurgeDays <= 3650);

  const currentPreviewKey = `${purgeOperator}:${purgeOperator === 'all' ? 'all' : parsedPurgeDays}`;
  const isPreviewLoading =
    purgeModalOpen && isPurgeDaysValid && purgePreview.key !== currentPreviewKey;
  const effectivePreviewError = !isPurgeDaysValid
    ? 'Masukkan jumlah hari bilangan bulat antara 1 hingga 3650.'
    : purgePreview.key === currentPreviewKey
      ? purgePreview.error
      : '';
  const effectivePreviewCount =
    isPurgeDaysValid && purgePreview.key === currentPreviewKey ? purgePreview.count : null;
  const effectivePreviewCutoffIso =
    isPurgeDaysValid && purgePreview.key === currentPreviewKey ? purgePreview.cutoffIso : null;

  useEffect(() => {
    if (!purgeModalOpen || !isPurgeDaysValid) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const payload =
        purgeOperator === 'all'
          ? { operator: 'all' }
          : { operator: purgeOperator, days: parsedPurgeDays };

      const res = await previewPurgeAiHistoryAction(payload);
      if (cancelled) return;

      if (!res?.ok) {
        setPurgePreview({
          key: currentPreviewKey,
          count: null,
          cutoffIso: null,
          error: res?.error || 'Gagal menghitung pratinjau riwayat.',
        });
        return;
      }

      setPurgePreview({
        key: currentPreviewKey,
        count: Number(res.count || 0),
        cutoffIso: res.cutoffIso || null,
        error: '',
      });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [purgeModalOpen, purgeOperator, parsedPurgeDays, isPurgeDaysValid, currentPreviewKey]);

  const handleApplyFilter = async (e) => {
    e?.preventDefault?.();
    setLoading(true);
    try {
      const res = await filterAiHistoryAction(filters);
      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Memuat Riwayat',
          message: res?.error || 'Error.',
        });
        return;
      }
      setLogs(res.logs || []);
      setProviderSummaries(res.providerSummaries || []);
      setAdminLeaderboard(res.adminLeaderboard || []);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPurgeModal = () => {
    setPurgeOperator('older_than');
    setPurgeDaysInput(String(retentionDays || 90));
    setPurgePreview({ key: '', count: null, cutoffIso: null, error: '' });
    setPurgeModalOpen(true);
  };

  const handlePurge = async () => {
    if (!isPurgeDaysValid) return;
    setPurging(true);
    try {
      const payload =
        purgeOperator === 'all'
          ? { operator: 'all' }
          : { operator: purgeOperator, days: parsedPurgeDays };

      const res = await purgeOldAiHistoryAction(payload);
      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Membersihkan Log',
          message: res?.error || 'Error.',
        });
        return;
      }

      const summaryMessage =
        res.operator === 'all'
          ? `${res.deletedCount} baris seluruh riwayat AI berhasil dihapus.`
          : res.operator === 'newer_than'
            ? `${res.deletedCount} baris log kurang dari ${res.days} hari terakhir (< ${res.days} hari) dihapus.`
            : `${res.deletedCount} baris log lebih lama dari ${res.days} hari (> ${res.days} hari) dihapus.`;

      setPurgeModalOpen(false);
      setToast({
        open: true,
        type: 'success',
        title: 'Riwayat AI Dibersihkan',
        message: summaryMessage,
      });
      await handleApplyFilter();
    } finally {
      setPurging(false);
    }
  };

  const columns = [
    {
      key: 'created_at',
      header: 'Waktu',
      render: (row) => (
        <span className="whitespace-nowrap text-[11px] text-text-muted">
          {formatDateShort(row.created_at)}
        </span>
      ),
    },
    {
      key: 'admin_name_snapshot',
      header: 'Admin',
      render: (row) => (
        <span className="font-medium text-text-primary">{row.admin_name_snapshot}</span>
      ),
    },
    {
      key: 'provider_code',
      header: 'Provider / Akun',
      render: (row) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Badge variant="info">{row.provider_code}</Badge>
            <span className="text-[11px] font-mono text-text-secondary">{row.model_name}</span>
          </div>
          <p className="text-[10px] text-text-muted">{row.account_label_snapshot}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Kategori',
      render: (row) => (
        <div className="space-y-0.5">
          <Badge variant="neutral">{row.category}</Badge>
          <p className="text-[10px] text-text-muted">{row.source_channel}</p>
        </div>
      ),
    },
    {
      key: 'question_text',
      header: 'Pertanyaan & Jawaban',
      render: (row) => (
        <div className="max-w-[280px] space-y-0.5">
          <p className="truncate font-medium text-text-primary" title={row.question_text}>
            Q: {row.question_text || '-'}
          </p>
          <p className="truncate text-[11px] text-text-muted" title={row.answer_text}>
            A: {row.answer_text || row.error_message || '-'}
          </p>
        </div>
      ),
    },
    {
      key: 'total_tokens',
      header: 'Tokens (In/Out/Tot)',
      align: 'right',
      render: (row) => (
        <div className="font-mono text-[11px] text-right">
          <div className="font-semibold text-text-primary">
            {Number(row.total_tokens || 0).toLocaleString('id-ID')}
          </div>
          <div className="text-[10px] text-text-muted">
            {row.tokens_input || 0} / {row.tokens_output || 0}
          </div>
        </div>
      ),
    },
    {
      key: 'latency_ms',
      header: 'Latency / Proc',
      align: 'right',
      render: (row) => (
        <div className="font-mono text-[11px] text-right">
          <div>{row.latency_ms || 0} ms</div>
          <div className="text-[10px] text-text-muted">{row.processing_ms || 0} ms</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const meta = STATUS_META[row.status] || { variant: 'neutral', label: row.status };
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Detail',
      align: 'right',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedLog(row)}>
          <Icon name="Eye" size={13} />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Riwayat & Analitik AI</h1>
          <p className="text-xs text-text-muted">
            Rekap detail penggunaan per provider (tokens_input, tokens_output, total_tokens, processing_ms, latency_ms, status) & jejak pemakaian admin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            moduleId="ai"
            pagePath="/ai/history"
            title="Riwayat Penggunaan AI Assistant"
            filenameBase="riwayat-ai-assistant"
            columns={[
              { key: 'created_at', header: 'Waktu', widthWeight: 1.4 },
              { key: 'admin_name_snapshot', header: 'Admin', widthWeight: 1.2 },
              { key: 'provider_code', header: 'Provider', widthWeight: 0.9 },
              { key: 'model_name', header: 'Model', widthWeight: 1.2 },
              { key: 'category', header: 'Kategori', widthWeight: 1.1 },
              { key: 'question_text', header: 'Pertanyaan', widthWeight: 2.2 },
              { key: 'tokens_input', header: 'Tokens In', align: 'right', isNumeric: true, widthWeight: 0.8 },
              { key: 'tokens_output', header: 'Tokens Out', align: 'right', isNumeric: true, widthWeight: 0.8 },
              { key: 'total_tokens', header: 'Total Tokens', align: 'right', isNumeric: true, widthWeight: 0.9 },
              { key: 'processing_ms', header: 'Processing ms', align: 'right', isNumeric: true, widthWeight: 0.9 },
              { key: 'latency_ms', header: 'Latency ms', align: 'right', isNumeric: true, widthWeight: 0.9 },
              { key: 'status', header: 'Status', widthWeight: 0.9 },
            ]}
            rows={logs}
          />
          {canDeleteHistory && (
            <Button variant="secondary" size="sm" onClick={handleOpenPurgeModal}>
              <Icon name="Trash2" size={14} />
              <span>Bersihkan Riwayat</span>
            </Button>
          )}
        </div>
      </div>

      {/* Ringkasan per Provider */}
      {providerSummaries.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {providerSummaries.map((p) => (
            <Card key={p.provider_code}>
              <div className="flex items-center justify-between">
                <Badge variant="info">{p.provider_code}</Badge>
                <span className="text-[11px] text-text-muted">
                  Avg {p.avg_latency_ms} ms
                </span>
              </div>
              <p className="mt-2 text-lg font-bold tabular-nums text-text-primary">
                {p.total_requests.toLocaleString('id-ID')} req
              </p>
              <p className="mt-1 text-[11px] text-text-secondary">
                Tokens: <strong>{p.total_tokens.toLocaleString('id-ID')}</strong> (In:{' '}
                {p.tokens_input.toLocaleString('id-ID')} · Out:{' '}
                {p.tokens_output.toLocaleString('id-ID')})
              </p>
              <p className="mt-0.5 text-[11px] text-text-muted">
                Sukses: {p.success_count} · Gagal/Blokir: {p.failed_count}
              </p>
            </Card>
          ))}
        </div>
      )}

      {/* Rekam Jejak Akun Admin Paling Sering Memakai AI */}
      <Card
        title="Rekam Jejak Pengguna AI (Leaderboard Admin)"
        subtitle="Daftar akun admin yang paling sering memanfaatkan AI Assistant beserta konsumsi tokennya"
      >
        {adminLeaderboard.length === 0 ? (
          <p className="text-xs text-text-muted py-3 text-center">Belum ada data pengguna AI.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {adminLeaderboard.slice(0, 8).map((adm, idx) => (
              <div
                key={`${adm.admin_id}-${idx}`}
                className="rounded-lg border border-border-subtle bg-surface-elevated p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-text-primary truncate">
                    #{idx + 1} {adm.admin_name}
                  </span>
                  <Badge variant="info">{adm.total_requests}x</Badge>
                </div>
                <p className="text-[11px] text-text-secondary">
                  Total Token: <strong>{adm.total_tokens.toLocaleString('id-ID')}</strong>
                </p>
                <p className="text-[10px] text-text-muted">
                  Avg Latency: {adm.avg_latency_ms} ms · Terakhir: {formatDateShort(adm.last_used_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Filter & Tabel Detail */}
      <Card
        title={`Log Interaksi AI Detail (${logs.length})`}
        subtitle="Filter berdasarkan provider, status, kategori, admin, rentang tanggal, atau kata kunci"
      >
        <form onSubmit={handleApplyFilter} className="mb-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Provider"
              value={filters.provider_code}
              options={[
                { value: 'all', label: 'Semua Provider' },
                { value: 'openai', label: 'OpenAI' },
                { value: 'gemini', label: 'Google Gemini' },
                { value: 'anthropic', label: 'Anthropic Claude' },
                { value: 'openai_compatible', label: 'OpenAI-Compatible' },
                { value: 'rbac_guard', label: 'RBAC Guard' },
              ]}
              onChange={(e) => setFilters((p) => ({ ...p, provider_code: e.target.value }))}
            />
            <Select
              label="Status"
              value={filters.status}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'success', label: 'Sukses' },
                { value: 'failover_recovered', label: 'Failover OK' },
                { value: 'failed', label: 'Gagal' },
                { value: 'rate_limited', label: 'Rate Limit' },
                { value: 'unauthorized_data', label: 'RBAC Ditolak' },
                { value: 'security_blocked', label: 'Security Guard Blokir' },
              ]}
              onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
            />
            <Select
              label="Kategori"
              value={filters.category}
              options={[
                { value: 'all', label: 'Semua Kategori' },
                { value: 'general', label: 'Chat Umum' },
                { value: 'faq', label: 'FAQ / Data Mentah' },
                { value: 'finance_parse', label: 'Finance Input Helper' },
                { value: 'data_query_finance', label: 'Query Data Finance' },
                { value: 'data_query_accounting', label: 'Query Data Accounting' },
                { value: 'data_query_form', label: 'Query Data Form' },
                { value: 'data_query_qrcode', label: 'Query Data QR Code' },
                { value: 'mcp_tool', label: 'Remote MCP Tool' },
              ]}
              onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
            />
            <Select
              label="Akun Admin"
              value={filters.admin_id}
              options={[
                { value: 'all', label: 'Semua Admin' },
                ...adminLeaderboard
                  .filter((a) => a.admin_id && a.admin_id !== 'unknown')
                  .map((a) => ({ value: a.admin_id, label: a.admin_name })),
              ]}
              onChange={(e) => setFilters((p) => ({ ...p, admin_id: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
            <Input
              label="Dari Tanggal"
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters((p) => ({ ...p, date_from: e.target.value }))}
            />
            <Input
              label="Sampai Tanggal"
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilters((p) => ({ ...p, date_to: e.target.value }))}
            />
            <Input
              label="Cari Pertanyaan / Jawaban / Model"
              placeholder="Ketik kata kunci..."
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
            />
            <Button type="submit" loading={loading}>
              <Icon name="Filter" size={14} />
              <span>Terapkan Filter</span>
            </Button>
          </div>
        </form>

        <ResponsiveDataTable
          columns={columns}
          rows={logs}
          emptyMessage="Tidak ada riwayat AI yang cocok dengan filter."
        />
      </Card>

      {/* Modal Detail Inspeksi Log */}
      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Detail Log Interaksi AI"
        description={
          selectedLog
            ? `${selectedLog.provider_code} · ${selectedLog.model_name} · ${selectedLog.account_label_snapshot}`
            : ''
        }
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-md border border-border-subtle bg-surface-muted/40 p-3">
              <div>
                <p className="text-[10px] text-text-muted">Tokens Input</p>
                <p className="font-mono font-semibold">{selectedLog.tokens_input}</p>
              </div>
              <div>
                <p className="text-[10px] text-text-muted">Tokens Output</p>
                <p className="font-mono font-semibold">{selectedLog.tokens_output}</p>
              </div>
              <div>
                <p className="text-[10px] text-text-muted">Total Tokens</p>
                <p className="font-mono font-semibold">{selectedLog.total_tokens}</p>
              </div>
              <div>
                <p className="text-[10px] text-text-muted">Latency / Proc</p>
                <p className="font-mono font-semibold">
                  {selectedLog.latency_ms}ms / {selectedLog.processing_ms}ms
                </p>
              </div>
            </div>

            <div>
              <p className="font-semibold text-text-primary mb-1">Pertanyaan / Input:</p>
              <div className="max-h-40 overflow-y-auto rounded-md border border-border-subtle bg-surface-muted/30 p-3 whitespace-pre-wrap">
                {selectedLog.question_text || '-'}
              </div>
            </div>

            <div>
              <p className="font-semibold text-text-primary mb-1">Jawaban / Output:</p>
              <div className="max-h-56 overflow-y-auto rounded-md border border-border-subtle bg-surface-muted/30 p-3 whitespace-pre-wrap">
                {selectedLog.answer_text || selectedLog.error_message || '-'}
              </div>
            </div>

            {Array.isArray(selectedLog.security_flags) && selectedLog.security_flags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-danger">Security Flags:</span>
                {selectedLog.security_flags.map((f, i) => (
                  <Badge key={`${f}-${i}`} variant="danger">
                    {f}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Pembersihan Riwayat AI Fleksibel (> X Hari, < X Hari, atau Semua) */}
      <Modal
        open={purgeModalOpen}
        onClose={purging ? undefined : () => setPurgeModalOpen(false)}
        title="Bersihkan Riwayat AI"
        description="Pilih aturan rentang waktu (> lebih lama dari, < kurang dari, atau semua) serta jumlah hari preset maupun kustom."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={purging}
              onClick={() => setPurgeModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={purging}
              disabled={
                !isPurgeDaysValid ||
                isPreviewLoading ||
                Boolean(effectivePreviewError) ||
                effectivePreviewCount === 0
              }
              onClick={handlePurge}
            >
              <Icon name="Trash2" size={14} />
              <span>
                {effectivePreviewCount !== null
                  ? `Hapus Permanen (${effectivePreviewCount.toLocaleString('id-ID')})`
                  : 'Hapus Permanen'}
              </span>
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Pilihan Operator */}
          <div className="space-y-1.5">
            <p className="font-semibold text-text-primary">1. Mode Pembersihan</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {PURGE_OPERATOR_OPTIONS.map((opt) => {
                const active = purgeOperator === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPurgeOperator(opt.value)}
                    className={`rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-accent bg-accent/10 text-text-primary'
                        : 'border-border-subtle bg-surface hover:border-border-strong text-text-secondary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-text-primary">{opt.title}</span>
                      <Badge variant={active ? 'info' : 'neutral'}>{opt.symbol}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-text-muted">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pilihan Cepat & Input Custom Hari */}
          {purgeOperator !== 'all' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <p className="font-semibold text-text-primary">
                  2. Pilihan Cepat ({purgeOperator === 'older_than' ? '> Hari' : '< Hari'})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dayPresets.map((dayVal) => {
                    const isSelected = String(dayVal) === String(purgeDaysInput).trim();
                    const prefix = purgeOperator === 'older_than' ? '>' : '<';
                    return (
                      <button
                        key={dayVal}
                        type="button"
                        onClick={() => setPurgeDaysInput(String(dayVal))}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-accent bg-accent text-white'
                            : 'border-border-subtle bg-surface-muted/40 text-text-primary hover:border-border-strong'
                        }`}
                      >
                        {prefix} {dayVal} Hari
                      </button>
                    );
                  })}
                </div>
              </div>

              <Input
                label="Atau Masukkan Jumlah Hari Kustom (1 - 3650 Hari)"
                type="number"
                min={1}
                max={3650}
                step={1}
                placeholder="Contoh: 7, 30, 45, 90"
                value={purgeDaysInput}
                onChange={(e) => setPurgeDaysInput(e.target.value)}
                hint={
                  purgeOperator === 'older_than'
                    ? `Menghapus data yang dibuat lebih lama dari ${purgeDaysInput || '?'} hari yang lalu (> ${purgeDaysInput || '?'} hari).`
                    : `Menghapus data yang dibuat kurang dari ${purgeDaysInput || '?'} hari terakhir (< ${purgeDaysInput || '?'} hari).`
                }
              />
            </div>
          )}

          {/* Pratinjau Dampak Penghapusan */}
          <div className="rounded-md border border-border-strong bg-surface-muted/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-text-primary">Pratinjau Target Pembersihan</span>
              <Badge variant={purgeOperator === 'all' ? 'danger' : 'warning'}>
                {purgeOperator === 'all'
                  ? 'Semua Riwayat'
                  : `${purgeOperator === 'older_than' ? '>' : '<'} ${
                      isPurgeDaysValid ? parsedPurgeDays : '?'
                    } Hari`}
              </Badge>
            </div>

            {isPreviewLoading ? (
              <p className="text-text-muted">Menghitung jumlah baris log yang cocok...</p>
            ) : effectivePreviewError ? (
              <p className="text-danger font-medium">{effectivePreviewError}</p>
            ) : (
              <div className="space-y-1">
                <p className="text-text-primary">
                  Ditemukan{' '}
                  <strong className="font-mono text-danger">
                    {Number(effectivePreviewCount || 0).toLocaleString('id-ID')} baris
                  </strong>{' '}
                  riwayat AI yang akan dihapus permanen.
                </p>
                {effectivePreviewCutoffIso && (
                  <p className="text-[11px] text-text-muted">
                    Batas waktu:{' '}
                    <span className="font-mono text-text-secondary">
                      {purgeOperator === 'older_than' ? 'Sebelum' : 'Setelah'}{' '}
                      {formatDateTimeWIB(effectivePreviewCutoffIso)}
                    </span>
                  </p>
                )}
              </div>
            )}

            <div className="flex items-start gap-2 border-t border-border-subtle pt-2 text-[11px] text-text-muted">
              <Icon name="AlertTriangle" size={14} className="mt-0.5 shrink-0 text-danger" />
              <span>
                Tindakan ini menghapus data secara permanen dari database dan mencatat ringkasannya ke Audit Log keamanan.
              </span>
            </div>
          </div>
        </div>
      </Modal>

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

'use client';

import { useMemo, useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Badge } from '@ui/Badge';
import { Modal } from '@ui/Modal';
import { Icon } from '@ui/Icon';
import { ExportMenu } from '@ui/ExportMenu';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { PaymentProofPreviewModal } from '@/components/data-display/PaymentProofPreviewModal';
import { ResponsiveDataTable } from '@/components/data-display/ResponsiveDataTable';
import {
  formatCurrencyIDR,
  fromScaledCentsToNumericString,
  isBalancedAmounts,
  toScaledCentsBigInt,
} from '@/lib/currency';
import { toIsoDateOnly } from '@/lib/date';
import { ADJUSTMENT_TYPES } from '../schemas/accounting.schema';
import { createManualJournalAction } from '../actions/journal.action';
import { createAdjustingJournalAction } from '../actions/adjusting.action';
import { createCorrectingJournalAction } from '../actions/correcting.action';
import { deleteJournalEntryAction } from '../actions/delete-journal.action';
import { previewDeleteImpactAction } from '@modules/finance/actions/delete-transaction.action';

const VARIANT_META = {
  general: {
    title: 'Buku Jurnal Umum',
    subtitle: 'Pencatatan transaksi kronologis harian (Nomor Sequence JRN)',
    buttonLabel: 'Input Manual',
    modalTitle: 'Input Jurnal Umum Manual',
    pagePath: '/accounting/journal',
    filenameBase: 'jurnal-umum',
  },
  adjusting: {
    title: 'Buku Jurnal Penyesuaian',
    subtitle: 'Penyesuaian akrual, depresiasi, dan alokasi akhir periode (Nomor Sequence AJE)',
    buttonLabel: 'Input Manual',
    modalTitle: 'Input Jurnal Penyesuaian Akhir Periode',
    pagePath: '/accounting/adjusting',
    filenameBase: 'jurnal-penyesuaian',
  },
  correction: {
    title: 'Buku Jurnal Koreksi',
    subtitle: 'Pembalik (reversal) & koreksi kesalahan atas jurnal terposting (Nomor Sequence COR)',
    buttonLabel: 'Input Manual',
    modalTitle: 'Buat Jurnal Koreksi / Pembalik',
    pagePath: '/accounting/correction',
    filenameBase: 'jurnal-koreksi',
  },
};

export function JournalEntryEditor({
  variant = 'general', // 'general' | 'adjusting' | 'correction'
  coaAccounts = [],
  journalEntries = [],
  sourceEntriesForCorrection = [],
}) {
  const meta = VARIANT_META[variant] || VARIANT_META.general;
  const [entries, setEntries] = useState(journalEntries);
  const [modalOpen, setModalOpen] = useState(false);
  const [proofModalEntry, setProofModalEntry] = useState(null);
  const [periodFilter, setPeriodFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    entryId: null,
    entryNumber: '',
    entityLabel: '',
    impactItems: [],
    loadingImpact: false,
    deleting: false,
  });

  // Form states di dalam Modal
  const todayIso = toIsoDateOnly();
  const [entryDate, setEntryDate] = useState(todayIso);
  const [periodYm, setPeriodYm] = useState(todayIso.slice(0, 7));
  const [entryMode, setEntryMode] = useState('double');
  const [adjustmentType, setAdjustmentType] = useState('accrued_expense');
  const [correctionType, setCorrectionType] = useState('reversal');
  const [selectedOriginKey, setSelectedOriginKey] = useState(
    sourceEntriesForCorrection[0]
      ? `${sourceEntriesForCorrection[0].origin_kind}:${sourceEntriesForCorrection[0].id}`
      : ''
  );
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState([
    { coa_id: coaAccounts[0]?.id || '', debit: '0', credit: '0', dimension: 'accrual', memo: '' },
    { coa_id: coaAccounts[6]?.id || coaAccounts[1]?.id || '', debit: '0', credit: '0', dimension: 'accrual', memo: '' },
  ]);

  const coaMap = useMemo(() => {
    const m = new Map();
    for (const c of coaAccounts) m.set(c.id, c);
    return m;
  }, [coaAccounts]);

  const originNumberMap = useMemo(() => {
    const m = new Map();
    for (const src of sourceEntriesForCorrection) {
      m.set(src.id, src.entry_number);
    }
    return m;
  }, [sourceEntriesForCorrection]);

  const coaOptions = useMemo(
    () =>
      coaAccounts
        .filter((c) => c.account_type !== 'budget')
        .map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })),
    [coaAccounts]
  );

  // Saat memilih jurnal asal pada mode koreksi, isi otomatis baris pembalik
  const handleSelectOrigin = (compositeKey) => {
    setSelectedOriginKey(compositeKey);
    const [, originId] = String(compositeKey).split(':');
    const found = sourceEntriesForCorrection.find((s) => s.id === originId);
    if (!found) return;

    setDescription(`Koreksi atas ${found.entry_number}: ${found.description}`);
    const reversedLines = (found.lines || [])
      .filter((l) => (l.dimension || 'accrual') === 'accrual')
      .map((l) => ({
        coa_id: l.coa_id,
        debit: String(l.credit || '0'),
        credit: String(l.debit || '0'),
        dimension: 'accrual',
        memo: `Pembalik ${found.entry_number}`,
      }));

    if (reversedLines.length >= 2) {
      setLines(reversedLines);
    }
  };

  const openManualModal = () => {
    setFeedback({ type: '', text: '' });
    if (variant === 'correction' && sourceEntriesForCorrection[0]) {
      const key = `${sourceEntriesForCorrection[0].origin_kind}:${sourceEntriesForCorrection[0].id}`;
      handleSelectOrigin(key);
    }
    setModalOpen(true);
  };

  const totalDebitStr = fromScaledCentsToNumericString(
    lines.reduce((acc, l) => acc + toScaledCentsBigInt(l.debit), 0n)
  );
  const totalCreditStr = fromScaledCentsToNumericString(
    lines.reduce((acc, l) => acc + toScaledCentsBigInt(l.credit), 0n)
  );
  const balanced = isBalancedAmounts(totalDebitStr, totalCreditStr);

  const handleLineChange = (idx, field, val) => {
    setLines((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { coa_id: coaAccounts[0]?.id || '', debit: '0', credit: '0', dimension: 'accrual', memo: '' },
    ]);
  };

  // Bentuk Baris Tabel Jurnal Standar Akuntansi (Seperti Tabel Neraca)
  const { flatRows, grandDebitStr, grandCreditStr } = useMemo(() => {
    const filtered = periodFilter
      ? entries.filter((e) => String(e.entry_date || '').startsWith(periodFilter))
      : entries;

    const out = [];
    let sumD = 0n;
    let sumC = 0n;

    for (const entry of filtered) {
      const entryLines = (entry.lines || []).filter(
        (l) => (l.dimension || 'accrual') === 'accrual'
      );
      const originId = entry.original_journal_id || entry.original_adjusting_id;
      const originRef = originId ? originNumberMap.get(originId) || 'Jurnal Asal' : '';

      entryLines.forEach((line, idx) => {
        const coa = coaMap.get(line.coa_id);
        const dBig = toScaledCentsBigInt(line.debit);
        const cBig = toScaledCentsBigInt(line.credit);
        sumD += dBig;
        sumC += cBig;

        const isCreditLine = cBig > 0n && dBig === 0n;

        out.push({
          id: `${entry.id}_${idx}`,
          entry_id: entry.id,
          entry_number_raw: entry.entry_number,
          isFirstLine: idx === 0,
          isCreditLine,
          entry_date: idx === 0 ? entry.entry_date : '',
          entry_number: idx === 0 ? entry.entry_number : '',
          coa_code: coa?.code || '-',
          account_name: coa?.name || '-',
          export_account_name: isCreditLine ? `    ${coa?.name || '-'}` : coa?.name || '-',
          description:
            idx === 0
              ? variant === 'correction'
                ? `${entry.description}${originRef ? ` [Ref: ${originRef}]` : ''} — Alasan: ${entry.reason || '-'}`
                : entry.description
              : line.memo || '',
          debit: fromScaledCentsToNumericString(dBig),
          credit: fromScaledCentsToNumericString(cBig),
          export_debit: dBig > 0n ? fromScaledCentsToNumericString(dBig) : '-',
          export_credit: cBig > 0n ? fromScaledCentsToNumericString(cBig) : '-',
          proof_storage_path: idx === 0 ? entry.proof_storage_path || null : null,
        });
      });
    }

    return {
      flatRows: out,
      grandDebitStr: fromScaledCentsToNumericString(sumD),
      grandCreditStr: fromScaledCentsToNumericString(sumC),
    };
  }, [entries, periodFilter, coaMap, originNumberMap, variant]);

  const tableColumns = [
    { key: 'entry_date', header: 'Tanggal' },
    {
      key: 'entry_number',
      header: 'No. Jurnal',
      render: (r) =>
        r.entry_number ? (
          <span className="font-mono font-semibold text-text-primary">{r.entry_number}</span>
        ) : (
          ''
        ),
    },
    {
      key: 'coa_code',
      header: 'Kode Akun',
      render: (r) => <span className="font-mono text-text-secondary">{r.coa_code}</span>,
    },
    {
      key: 'account_name',
      header: 'Nama Akun',
      render: (r) => (
        <span className={r.isCreditLine ? 'pl-5 text-text-secondary' : 'font-medium text-text-primary'}>
          {r.account_name}
        </span>
      ),
    },
    {
      key: 'description',
      header: 'Uraian / Keterangan',
      render: (r) => <span className="text-text-secondary">{r.description}</span>,
    },
    {
      key: 'debit',
      header: 'Debit',
      align: 'right',
      render: (r) => (Number(r.debit) > 0 ? formatCurrencyIDR(r.debit) : '-'),
    },
    {
      key: 'credit',
      header: 'Kredit',
      align: 'right',
      render: (r) => (Number(r.credit) > 0 ? formatCurrencyIDR(r.credit) : '-'),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) =>
        r.isFirstLine ? (
          <div className="inline-flex items-center gap-1">
            {r.proof_storage_path && (
              <Button
                variant="secondary"
                size="icon"
                title="Lihat bukti pembayaran asal"
                onClick={() => setProofModalEntry(r)}
              >
                <Icon name="Image" size={14} />
              </Button>
            )}
            <Button
              variant="danger"
              size="icon"
              title="Hapus jurnal & entitas terkait"
              onClick={() => openDeleteJournalDialog(r)}
            >
              <Icon name="Trash2" size={14} />
            </Button>
          </div>
        ) : null,
    },
  ];

  const exportColumns = [
    { key: 'entry_date', header: 'Tanggal', widthWeight: 1 },
    { key: 'entry_number', header: 'No. Jurnal', widthWeight: 1.4 },
    { key: 'coa_code', header: 'Kode Akun', widthWeight: 0.9 },
    { key: 'export_account_name', header: 'Nama Akun', widthWeight: 1.8 },
    { key: 'description', header: 'Uraian', widthWeight: 2.2 },
    { key: 'export_debit', header: 'Debit', align: 'right', isNumeric: true, widthWeight: 1.3 },
    { key: 'export_credit', header: 'Kredit', align: 'right', isNumeric: true, widthWeight: 1.3 },
    ...(variant === 'general'
      ? [
          {
            key: 'proof_attachment',
            header: 'Lampiran Bukti',
            isAttachmentLink: true,
            widthWeight: 1.2,
          },
        ]
      : []),
  ];

  const openDeleteJournalDialog = async (row) => {
    const previewKind =
      variant === 'adjusting'
        ? 'adjusting_entry'
        : variant === 'correction'
          ? 'correcting_entry'
          : 'journal_entry';

    setDeleteDialog({
      open: true,
      entryId: row.entry_id,
      entryNumber: row.entry_number_raw,
      entityLabel: row.entry_number_raw,
      impactItems: [],
      loadingImpact: true,
      deleting: false,
    });

    const preview = await previewDeleteImpactAction({
      kind: previewKind,
      id: row.entry_id,
    });

    setDeleteDialog((prev) => ({
      ...prev,
      loadingImpact: false,
      entityLabel: preview?.entityLabel || prev.entityLabel,
      impactItems: preview?.impactItems || [],
    }));
  };

  const handleConfirmDeleteJournal = async () => {
    if (!deleteDialog.entryId) return;
    const deleteKind =
      variant === 'adjusting'
        ? 'adjusting'
        : variant === 'correction'
          ? 'correcting'
          : 'general';

    setDeleteDialog((prev) => ({ ...prev, deleting: true }));
    try {
      const res = await deleteJournalEntryAction({
        kind: deleteKind,
        entry_id: deleteDialog.entryId,
      });

      if (!res?.ok) {
        setFeedback({ type: 'danger', text: res?.error || 'Gagal menghapus jurnal.' });
        setDeleteDialog((prev) => ({ ...prev, deleting: false }));
        return;
      }

      setEntries((prev) => prev.filter((e) => e.id !== deleteDialog.entryId));
      setFeedback({
        type: 'success',
        text: `Jurnal ${deleteDialog.entryNumber} beserta seluruh keterkaitannya berhasil dihapus permanen.`,
      });
      setDeleteDialog({
        open: false,
        entryId: null,
        entryNumber: '',
        entityLabel: '',
        impactItems: [],
        loadingImpact: false,
        deleting: false,
      });
    } finally {
      setDeleteDialog((prev) => ({ ...prev, deleting: false }));
    }
  };

  const handleSubmitModal = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });

    try {
      let res;
      if (variant === 'general') {
        res = await createManualJournalAction({
          entry_date: entryDate,
          entry_mode: entryMode,
          description,
          lines,
        });
      } else if (variant === 'adjusting') {
        res = await createAdjustingJournalAction({
          entry_date: entryDate,
          period_ym: periodYm,
          adjustment_type: adjustmentType,
          description,
          lines,
        });
      } else {
        const [originKind, originId] = String(selectedOriginKey || '').split(':');
        if (!originKind || !originId) {
          setFeedback({ type: 'danger', text: 'Pilih jurnal asal yang akan dikoreksi.' });
          return;
        }
        res = await createCorrectingJournalAction({
          entry_date: entryDate,
          period_ym: periodYm,
          correction_type: correctionType,
          origin_kind: originKind,
          origin_entry_id: originId,
          reason,
          description,
          lines,
        });
      }

      if (!res?.ok) {
        setFeedback({ type: 'danger', text: res?.error || 'Gagal memposting jurnal.' });
        return;
      }

      setEntries((prev) => [res.entry, ...prev]);
      setModalOpen(false);
      setDescription('');
      setReason('');
      setFeedback({
        type: 'success',
        text: `Jurnal ${res.entry.entry_number} berhasil diposting.`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback.text && !modalOpen && (
        <div
          className={`rounded-md border px-3.5 py-2 text-xs font-medium ${
            feedback.type === 'danger'
              ? 'border-danger text-danger bg-surface'
              : 'border-border-strong text-text-primary bg-surface'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              aria-label="Filter periode bulan"
              className="h-8 rounded-md border border-border-strong bg-surface px-2.5 text-xs text-text-primary focus:border-accent focus:outline-none"
            />
            {periodFilter && (
              <Button variant="ghost" size="sm" onClick={() => setPeriodFilter('')}>
                Semua
              </Button>
            )}
            <ExportMenu
              moduleId="accounting"
              pagePath={meta.pagePath}
              title={meta.title}
              subtitle={periodFilter ? `Periode ${periodFilter}` : 'Semua Periode'}
              filenameBase={meta.filenameBase}
              columns={exportColumns}
              rows={flatRows}
              footerRow={{
                entry_date: '',
                entry_number: '',
                coa_code: '',
                export_account_name: 'TOTAL KESELURUHAN',
                description: '',
                export_debit: grandDebitStr,
                export_credit: grandCreditStr,
              }}
            />
            <Button size="sm" onClick={openManualModal}>
              <Icon name="Plus" size={14} />
              <span>{meta.buttonLabel}</span>
            </Button>
          </div>
        }
      >
        <ResponsiveDataTable
          columns={tableColumns}
          rows={flatRows}
          emptyMessage="Belum ada baris jurnal tercatat pada kategori ini."
          footerRow={{
            account_name: 'TOTAL KESELURUHAN',
            debit: formatCurrencyIDR(grandDebitStr),
            credit: formatCurrencyIDR(grandCreditStr),
          }}
        />
      </Card>

      {/* Modal Input Jurnal Manual */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={meta.modalTitle}
        description="Total Debit wajib sama dengan Total Kredit sebelum jurnal dapat diposting."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmitModal} className="space-y-4">
          {variant === 'general' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Tanggal"
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
              <Select
                label="Mode Entry"
                value={entryMode}
                options={[
                  { value: 'double', label: 'Double-Entry (2 Kaki)' },
                  { value: 'triple', label: 'Triple-Entry (3 Kaki)' },
                  { value: 'fourple', label: 'Fourple-Entry (4 Kaki)' },
                ]}
                onChange={(e) => setEntryMode(e.target.value)}
              />
              <Input
                label="Uraian Transaksi"
                required
                placeholder="Contoh: Pembayaran sewa ruang"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          )}

          {variant === 'adjusting' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Tanggal Penyesuaian"
                type="date"
                required
                value={entryDate}
                onChange={(e) => {
                  setEntryDate(e.target.value);
                  if (e.target.value.length >= 7) {
                    setPeriodYm(e.target.value.slice(0, 7));
                  }
                }}
              />
              <Input
                label="Periode Akuntansi (YYYY-MM)"
                type="month"
                required
                value={periodYm}
                onChange={(e) => setPeriodYm(e.target.value)}
              />
              <Select
                label="Jenis Penyesuaian"
                value={adjustmentType}
                options={ADJUSTMENT_TYPES}
                onChange={(e) => setAdjustmentType(e.target.value)}
              />
              <Input
                label="Uraian Penyesuaian"
                required
                placeholder="Contoh: Penyusutan peralatan bulan berjalan"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          )}

          {variant === 'correction' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  label="Tanggal Koreksi"
                  type="date"
                  required
                  value={entryDate}
                  onChange={(e) => {
                    setEntryDate(e.target.value);
                    if (e.target.value.length >= 7) {
                      setPeriodYm(e.target.value.slice(0, 7));
                    }
                  }}
                />
                <Input
                  label="Periode (YYYY-MM)"
                  type="month"
                  required
                  value={periodYm}
                  onChange={(e) => setPeriodYm(e.target.value)}
                />
                <Select
                  label="Metode Koreksi"
                  value={correctionType}
                  options={[
                    { value: 'reversal', label: 'Pembalik Penuh (Reversal)' },
                    { value: 'error_correction', label: 'Koreksi Kesalahan Akun/Nominal' },
                  ]}
                  onChange={(e) => setCorrectionType(e.target.value)}
                />
              </div>

              <Select
                label="Jurnal Asal yang Dikoreksi"
                value={selectedOriginKey}
                options={
                  sourceEntriesForCorrection.length > 0
                    ? sourceEntriesForCorrection.map((src) => ({
                        value: `${src.origin_kind}:${src.id}`,
                        label: `${src.entry_number} (${src.entry_date}) — ${src.description}`,
                      }))
                    : [{ value: '', label: 'Belum ada jurnal terposting' }]
                }
                onChange={(e) => handleSelectOrigin(e.target.value)}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Alasan Koreksi (Wajib untuk Audit)"
                  required
                  placeholder="Contoh: Salah klasifikasi akun beban"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <Input
                  label="Uraian Jurnal Koreksi"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Tabel Input Baris Akun */}
          <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-muted text-text-secondary">
                  <th className="px-3 py-2 font-semibold">Akun COA</th>
                  <th className="px-3 py-2 font-semibold w-36">Debit</th>
                  <th className="px-3 py-2 font-semibold w-36">Kredit</th>
                  <th className="px-3 py-2 font-semibold w-40">Memo Baris</th>
                  <th className="px-2 py-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle bg-surface">
                {lines.map((line, idx) => (
                  <tr key={idx}>
                    <td className="p-2">
                      <Select
                        value={line.coa_id}
                        options={coaOptions}
                        onChange={(e) => handleLineChange(idx, 'coa_id', e.target.value)}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={variant === 'correction' && correctionType === 'reversal'}
                        value={line.debit}
                        onChange={(e) => handleLineChange(idx, 'debit', e.target.value)}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={variant === 'correction' && correctionType === 'reversal'}
                        value={line.credit}
                        onChange={(e) => handleLineChange(idx, 'credit', e.target.value)}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        placeholder="Catatan baris"
                        value={line.memo || ''}
                        onChange={(e) => handleLineChange(idx, 'memo', e.target.value)}
                      />
                    </td>
                    <td className="p-2 text-center">
                      {lines.length > 2 && !(variant === 'correction' && correctionType === 'reversal') && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                        >
                          <Icon name="Trash2" size={14} />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span>
                Debit: <strong className="font-mono">{formatCurrencyIDR(totalDebitStr)}</strong>
              </span>
              <span>
                Kredit: <strong className="font-mono">{formatCurrencyIDR(totalCreditStr)}</strong>
              </span>
              <Badge variant={balanced ? 'primary' : 'warning'}>
                {balanced ? 'Seimbang' : 'Belum Seimbang'}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              {!(variant === 'correction' && correctionType === 'reversal') && (
                <Button variant="secondary" size="sm" onClick={addLine}>
                  <Icon name="Plus" size={13} />
                  <span>Tambah Baris</span>
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={!balanced} loading={saving}>
                <Icon name="Check" size={13} />
                <span>Posting Jurnal</span>
              </Button>
            </div>
          </div>

          {feedback.text && (
            <p className="text-xs font-medium text-danger">{feedback.text}</p>
          )}
        </form>
      </Modal>

      <PaymentProofPreviewModal
        open={Boolean(proofModalEntry)}
        onClose={() => setProofModalEntry(null)}
        storagePath={proofModalEntry?.proof_storage_path || ''}
        title={`Bukti Pembayaran Jurnal — ${proofModalEntry?.entry_number_raw || ''}`}
        subtitle={proofModalEntry?.description || ''}
        moduleId="accounting"
        pagePath={meta.pagePath}
      />

      <ConfirmDeleteDialog
        open={deleteDialog.open}
        onClose={() =>
          setDeleteDialog((prev) => ({ ...prev, open: false, entryId: null }))
        }
        onConfirm={handleConfirmDeleteJournal}
        title="Peringatan Hapus Jurnal Akuntansi"
        entityLabel={deleteDialog.entityLabel}
        impactItems={deleteDialog.impactItems}
        loadingImpact={deleteDialog.loadingImpact}
        submitting={deleteDialog.deleting}
      />
    </div>
  );
}

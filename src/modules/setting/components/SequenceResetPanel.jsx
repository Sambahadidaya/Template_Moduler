'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Input } from '@ui/Input';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { Toast } from '@ui/Toast';
import {
  resetAllSequencesAction,
  resetSingleSequenceAction,
} from '../actions/sequence-reset.action';

export function SequenceResetPanel({ initialSequences = [] }) {
  const [sequences, setSequences] = useState(initialSequences);
  const [drafts, setDrafts] = useState(() => {
    const map = {};
    for (const item of initialSequences) {
      map[item.seq_key] = {
        next_value: String(item.next_value ?? 1),
        custom_prefix: item.custom_prefix || item.default_prefix,
        pad_length: String(item.pad_length ?? 6),
      };
    }
    return map;
  });
  const [loadingKey, setLoadingKey] = useState('');
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const syncDraftsFromList = (list) => {
    setSequences(list);
    const nextMap = {};
    for (const item of list) {
      nextMap[item.seq_key] = {
        next_value: String(item.next_value ?? 1),
        custom_prefix: item.custom_prefix || item.default_prefix,
        pad_length: String(item.pad_length ?? 6),
      };
    }
    setDrafts(nextMap);
  };

  const handleUpdateDraft = (seqKey, patch) => {
    setDrafts((prev) => ({
      ...prev,
      [seqKey]: {
        ...(prev[seqKey] || {}),
        ...patch,
      },
    }));
  };

  const handleSaveOrResetSingle = async (item, forceToOne = false) => {
    const draft = drafts[item.seq_key] || {};
    const targetValue = forceToOne
      ? item.seq_key === 'coa'
        ? 1001
        : 1
      : Number(draft.next_value || 1);

    setLoadingKey(item.seq_key);
    try {
      const res = await resetSingleSequenceAction({
        seq_key: item.seq_key,
        next_value: targetValue,
        custom_prefix: draft.custom_prefix || item.default_prefix,
        pad_length: Number(draft.pad_length || item.pad_length || 6),
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Mengatur Sequence',
          message: res?.error || 'Periksa kembali input Anda.',
        });
        return;
      }

      syncDraftsFromList(res.sequences || []);
      setToast({
        open: true,
        type: 'success',
        title: 'Sequence Berhasil Diperbarui',
        message: `${item.label} kini dimulai pada urutan ke-${targetValue}.`,
      });
    } finally {
      setLoadingKey('');
    }
  };

  const handleResetAll = async () => {
    setLoadingKey('ALL');
    try {
      const res = await resetAllSequencesAction();
      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Mereset Semua Sequence',
          message: res?.error || 'Terjadi kesalahan.',
        });
        return;
      }

      syncDraftsFromList(res.sequences || []);
      setConfirmAllOpen(false);
      setToast({
        open: true,
        type: 'success',
        title: 'Seluruh Sequence Direset',
        message: 'Seluruh sequence penomoran dokumen telah dikembalikan ke nilai awal 1.',
      });
    } finally {
      setLoadingKey('');
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Daftar Sequence Penomoran Sistem"
        subtitle="Anda dapat memilih mereset salah satu sequence saja (misal Jurnal Umum ke 3) atau mengkustomisasi prefix & panjang digit"
        actions={
          <Button
            variant="danger"
            size="sm"
            onClick={() => setConfirmAllOpen(true)}
          >
            <Icon name="RotateCcw" size={14} />
            <span>Reset Semua Sequence ke 1</span>
          </Button>
        }
      >
        <div className="space-y-3">
          {sequences.map((item) => {
            const draft = drafts[item.seq_key] || {
              next_value: String(item.next_value ?? 1),
              custom_prefix: item.custom_prefix,
              pad_length: String(item.pad_length ?? 6),
            };

            return (
              <div
                key={item.seq_key}
                className="rounded-lg border border-border-subtle bg-surface-muted p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-text-primary">{item.label}</p>
                    <p className="font-mono text-[11px] text-text-muted">
                      Sequence DB: {item.seq_name || item.seq_key}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-text-muted">Nomor Berikutnya:</span>
                    <Badge variant="primary">{item.next_preview}</Badge>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <Input
                      label="Custom Prefix"
                      value={draft.custom_prefix}
                      onChange={(e) =>
                        handleUpdateDraft(item.seq_key, {
                          custom_prefix: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label="Digit Nol (Pad)"
                      type="number"
                      min={3}
                      max={10}
                      value={draft.pad_length}
                      onChange={(e) =>
                        handleUpdateDraft(item.seq_key, { pad_length: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      label="Set Urutan Berikutnya Ke"
                      type="number"
                      min={1}
                      value={draft.next_value}
                      hint="Contoh: isi 3 untuk mulai dari 3"
                      onChange={(e) =>
                        handleUpdateDraft(item.seq_key, { next_value: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-4 flex flex-wrap items-end justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={loadingKey === item.seq_key}
                      onClick={() => handleSaveOrResetSingle(item, true)}
                    >
                      <Icon name="RotateCcw" size={13} />
                      <span>Reset ke {item.seq_key === 'coa' ? '1001' : '1'}</span>
                    </Button>
                    <Button
                      size="sm"
                      loading={loadingKey === item.seq_key}
                      onClick={() => handleSaveOrResetSingle(item, false)}
                    >
                      <Icon name="Save" size={13} />
                      <span>Terapkan Custom</span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <ConfirmDeleteDialog
        open={confirmAllOpen}
        onClose={() => setConfirmAllOpen(false)}
        onConfirm={handleResetAll}
        title="Konfirmasi Reset Seluruh Sequence"
        description="Seluruh penomoran dokumen (TRX, KWT, INV, JRN, AJE, COR, REG) akan dikembalikan ke urutan awal."
        entityLabel="Seluruh Sequence Sistem"
        confirmLabel="Ya, Reset Semua ke 1"
        impactItems={[
          'Nomor Transaksi Finance (TRX), Kwitansi (KWT), dan Invoice (INV) kembali ke urutan 000001.',
          'Nomor Jurnal Umum (JRN), Penyesuaian (AJE), dan Koreksi (COR) kembali ke urutan 000001.',
          'Nomor Registrasi Responden Formulir (REG) kembali ke urutan 000001.',
          'Pastikan data transaksi pada periode bulan berjalan sudah kosong agar tidak terjadi bentrok nomor unik.',
        ]}
        submitting={loadingKey === 'ALL'}
      />

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

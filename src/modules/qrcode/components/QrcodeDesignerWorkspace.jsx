'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Select } from '@ui/Select';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import { ConfirmDeleteDialog } from '@ui/ConfirmDeleteDialog';
import { formatDateShort } from '@/lib/date';
import { DEFAULT_QR_DESIGN } from '../services/qr-renderer.service';
import {
  deleteQrDesignTemplateAction,
  saveQrDesignTemplateAction,
  setDefaultQrDesignTemplateAction,
} from '../actions/qrcode-design.action';
import { StyledQrCanvas } from './StyledQrCanvas';
import { QrDownloadDropdown } from './QrDownloadDropdown';
import { QrLogoCropperModal } from './QrLogoCropperModal';
import { QrcodeDesignInspectorPanel } from './QrcodeDesignInspectorPanel';

const BUILTIN_SAMPLE_QR = {
  id: '__sample__',
  qr_code_no: 1,
  qr_name: 'Contoh Nama QR Code',
  qr_content: 'https://webmoduler1.example.com/verifikasi/1',
  created_at: new Date().toISOString(),
};

/**
 * Workspace Desainer Multi-Template QR Code (/qrcode/design):
 * - Mendukung lebih dari 1 template gaya QR (buat baru, duplikat, edit, set default, hapus)
 * - Live preview sticky di kiri dengan pemilih sampel data QR & dropdown unduh PNG/SVG/JPEG/JPG
 * - Panel pengaturan lengkap di kanan
 */
export function QrcodeDesignerWorkspace({
  initialTemplates = [],
  sampleQrCodes = [],
  permissions = {},
}) {
  const safeInitialList =
    Array.isArray(initialTemplates) && initialTemplates.length > 0
      ? initialTemplates
      : [DEFAULT_QR_DESIGN];

  const [templates, setTemplates] = useState(safeInitialList);
  const [draft, setDraft] = useState(() => ({
    ...DEFAULT_QR_DESIGN,
    ...(safeInitialList.find((t) => t.is_default) || safeInitialList[0]),
  }));
  const [pendingLogoBase64, setPendingLogoBase64] = useState(null);
  const [clearLogoFlag, setClearLogoFlag] = useState(false);

  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [rawLogoSrc, setRawLogoSrc] = useState('');

  const [selectedSampleId, setSelectedSampleId] = useState(
    sampleQrCodes[0]?.id || BUILTIN_SAMPLE_QR.id
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const canWrite = Boolean(permissions?.is_superadmin || permissions?.can_write);
  const canEdit = Boolean(permissions?.is_superadmin || permissions?.can_edit);
  const canDelete = Boolean(permissions?.is_superadmin || permissions?.can_delete);

  const showToast = (type, title, message) => {
    setToast({ open: true, type, title, message });
  };

  const activeSample =
    sampleQrCodes.find((q) => q.id === selectedSampleId) || BUILTIN_SAMPLE_QR;

  const sampleBindings = {
    qr_name: activeSample.qr_name,
    qr_code_no: String(activeSample.qr_code_no),
    created_date: formatDateShort(activeSample.created_at),
  };

  const handleDraftPatch = (patch) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSwitchTemplate = (tplId) => {
    const found = templates.find((t) => t.id === tplId);
    if (!found) return;
    setDraft({ ...DEFAULT_QR_DESIGN, ...found });
    setPendingLogoBase64(null);
    setClearLogoFlag(false);
  };

  const handleNewTemplate = () => {
    setDraft({
      ...DEFAULT_QR_DESIGN,
      id: undefined,
      name: `Template QR #${templates.length + 1}`,
      is_default: false,
    });
    setPendingLogoBase64(null);
    setClearLogoFlag(false);
    showToast('info', 'Mode Template Baru', 'Atur gaya QR lalu klik "Simpan Template" untuk membuat preset baru.');
  };

  const handleDuplicateTemplate = () => {
    setDraft((prev) => ({
      ...prev,
      id: undefined,
      name: `${prev.name || 'Template QR'} (Salinan)`.slice(0, 100),
      is_default: false,
    }));
    showToast('info', 'Template Diduplikat', 'Klik "Simpan Template" untuk menyimpan salinan sebagai template baru.');
  };

  const handleSelectLogoFile = (file) => {
    if (file.size > 4 * 1024 * 1024) {
      showToast('error', 'Ukuran File Terlalu Besar', 'Ukuran gambar logo maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRawLogoSrc(String(reader.result || ''));
      setCropModalOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCroppedLogo = (croppedWebp) => {
    setPendingLogoBase64(croppedWebp);
    setClearLogoFlag(false);
    setDraft((prev) => ({
      ...prev,
      use_logo: true,
      logo_data_webp: croppedWebp,
    }));
  };

  const handleClearLogo = () => {
    setPendingLogoBase64(null);
    setClearLogoFlag(true);
    setDraft((prev) => ({
      ...prev,
      logo_data_webp: null,
    }));
  };

  const handleSave = async () => {
    const isUpdate = Boolean(draft.id);
    if ((isUpdate && !canEdit) || (!isUpdate && !canWrite)) {
      showToast('error', 'Akses Ditolak', 'Anda tidak memiliki izin untuk menyimpan template ini.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...draft,
        id: draft.id || undefined,
        logo_raw_base64: pendingLogoBase64 || undefined,
        clear_logo: clearLogoFlag,
      };
      const res = await saveQrDesignTemplateAction(payload);
      if (!res?.ok) {
        showToast('error', 'Gagal Menyimpan', res?.error || 'Tidak dapat menyimpan template desain QR.');
        return;
      }

      const saved = { ...DEFAULT_QR_DESIGN, ...res.template };
      setTemplates((prev) => {
        const mapped = prev
          .filter((item) => item.id)
          .map((item) => ({
            ...item,
            is_default: saved.is_default ? item.id === saved.id : item.is_default,
          }));
        const exists = mapped.some((item) => item.id === saved.id);
        return exists
          ? mapped.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...mapped];
      });
      setDraft(saved);
      setPendingLogoBase64(null);
      setClearLogoFlag(false);
      showToast('success', 'Template Tersimpan', `Template "${saved.name}" berhasil disimpan.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async () => {
    if (!draft.id) return;
    setSaving(true);
    try {
      const res = await setDefaultQrDesignTemplateAction({ id: draft.id });
      if (!res?.ok) {
        showToast('error', 'Gagal', res?.error || 'Tidak dapat menetapkan template default.');
        return;
      }
      setTemplates((prev) =>
        prev.map((item) => ({ ...item, is_default: item.id === draft.id }))
      );
      setDraft((prev) => ({ ...prev, is_default: true }));
      showToast('success', 'Default Diperbarui', `"${draft.name}" kini menjadi template default.`);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!draft.id) return;
    setDeleting(true);
    try {
      const res = await deleteQrDesignTemplateAction({ id: draft.id });
      if (!res?.ok) {
        showToast('error', 'Gagal Menghapus', res?.error || 'Template tidak dapat dihapus.');
        return;
      }
      const remaining = templates.filter((t) => t.id !== draft.id);
      const nextActive = remaining.find((t) => t.is_default) || remaining[0] || DEFAULT_QR_DESIGN;
      setTemplates(remaining.length > 0 ? remaining : [DEFAULT_QR_DESIGN]);
      setDraft({ ...DEFAULT_QR_DESIGN, ...nextActive });
      setDeleteDialogOpen(false);
      showToast('success', 'Template Dihapus', `Template "${draft.name}" telah dihapus permanen.`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Desain QR Code</h1>
          <p className="text-xs text-text-muted">
            Kelola multi-template gaya QR (warna, style modul, logo crop, radius border, teks statis/dinamis) untuk Modul QR & Kwitansi/Invoice
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/qrcode/create">
            <Button variant="secondary" size="sm">
              <Icon name="QrCode" size={14} />
              <span>Riwayat & Buat QR</span>
            </Button>
          </Link>
          <Link href="/finance/design-kwt-inv">
            <Button variant="secondary" size="sm">
              <Icon name="LayoutTemplate" size={14} />
              <span>Desain Kwitansi & Invoice</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Bar Manajemen Multi-Template */}
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1 sm:max-w-xs">
              <Select
                label={`Pilih Template Tersimpan (${templates.filter((t) => t.id).length})`}
                value={draft.id || ''}
                options={[
                  ...(!draft.id
                    ? [{ value: '', label: `* Draft Baru: ${draft.name || 'Template Baru'}` }]
                    : []),
                  ...templates
                    .filter((t) => t.id)
                    .map((tpl) => ({
                      value: tpl.id,
                      label: tpl.is_default ? `${tpl.name} (Default)` : tpl.name,
                    })),
                ]}
                onChange={(e) => {
                  if (e.target.value) handleSwitchTemplate(e.target.value);
                }}
              />
            </div>

            {draft.is_default && (
              <Badge variant="success" className="mb-1.5">
                Template Default Aktif
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <>
                <Button type="button" variant="secondary" size="sm" onClick={handleNewTemplate}>
                  <Icon name="Plus" size={14} />
                  <span>Template Baru</span>
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={handleDuplicateTemplate}>
                  <Icon name="Copy" size={14} />
                  <span>Duplikat</span>
                </Button>
              </>
            )}

            {draft.id && !draft.is_default && canEdit && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={handleSetDefault}
              >
                <Icon name="CheckCircle2" size={14} />
                <span>Jadikan Default</span>
              </Button>
            )}

            {draft.id && templates.filter((t) => t.id).length > 1 && canDelete && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={saving}
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Icon name="Trash2" size={13} />
                <span>Hapus</span>
              </Button>
            )}

            {(canWrite || canEdit) && (
              <Button type="button" size="sm" loading={saving} onClick={handleSave}>
                <Icon name="Save" size={14} />
                <span>{draft.id ? 'Simpan Perubahan' : 'Simpan Template Baru'}</span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Workspace 2 Kolom: Sticky Live Preview (Kiri) + Inspector Panel (Kanan) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-6 space-y-4">
            <Card
              title="Pratinjau Langsung QR Code"
              subtitle="Perubahan warna, style modul, logo, dan teks terlihat secara real-time"
            >
              <div className="space-y-4">
                <Select
                  label="Data Sampel Pratinjau"
                  value={activeSample.id}
                  options={[
                    ...sampleQrCodes.map((q) => ({
                      value: q.id,
                      label: `#${q.qr_code_no} — ${q.qr_name}`,
                    })),
                    { value: BUILTIN_SAMPLE_QR.id, label: 'Contoh Bawaan (#1 — Contoh Nama QR Code)' },
                  ]}
                  onChange={(e) => setSelectedSampleId(e.target.value)}
                />

                <div className="flex min-h-72 flex-col items-center justify-center rounded-md border border-border-subtle bg-surface-muted p-6">
                  <StyledQrCanvas
                    content={activeSample.qr_content}
                    design={draft}
                    bindings={sampleBindings}
                    maxSizePx={270}
                    alt={`Pratinjau ${draft.name}`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-text-muted">
                    <p>
                      Style: <strong className="text-text-primary">{draft.dot_style}</strong> | Kepadatan:{' '}
                      <strong className="text-text-primary">{draft.error_correction}</strong>
                    </p>
                  </div>
                  <QrDownloadDropdown
                    content={activeSample.qr_content}
                    design={draft}
                    bindings={sampleBindings}
                    filenameBase={`preview-${draft.name || 'qrcode'}`}
                    variant="secondary"
                    size="sm"
                    onDownloaded={(filename) =>
                      showToast('success', 'Berhasil Diunduh', `Contoh QR ${filename} berhasil diunduh.`)
                    }
                    onError={(msg) => showToast('error', 'Gagal Mengunduh', msg)}
                  />
                </div>
              </div>
            </Card>
          </div>
        </div>

        <div className="lg:col-span-7">
          <QrcodeDesignInspectorPanel
            draft={draft}
            onChange={handleDraftPatch}
            onSelectLogoFile={handleSelectLogoFile}
            onClearLogo={handleClearLogo}
          />
        </div>
      </div>

      <QrLogoCropperModal
        open={cropModalOpen}
        rawImageSrc={rawLogoSrc}
        onClose={() => setCropModalOpen(false)}
        onApplyCroppedBase64={handleApplyCroppedLogo}
      />

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleConfirmDelete}
        submitting={deleting}
        title="Hapus Template Desain QR"
        entityLabel={draft.name}
        impactItems={[
          'Template desain QR ini akan dihapus permanen dari tabel qr_design_templates.',
          'Elemen QR pada Kwitansi/Invoice yang mengacu ke template ini akan otomatis kembali ke gaya QR standar hitam-putih.',
        ]}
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

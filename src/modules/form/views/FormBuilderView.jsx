'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Modal } from '@ui/Modal';
import { Toast } from '@ui/Toast';
import { computeFormPricing, formatCurrencyIDR } from '@/lib/currency';
import { FormHeaderImageCropper } from '../components/FormHeaderImageCropper';
import { useFormBuilder } from '../hooks/useFormBuilder';
import { saveDynamicFormAction } from '../actions/form-builder.action';

const QUESTION_TYPE_OPTIONS = [
  { value: 'text', label: 'Jawaban Singkat (Text)' },
  { value: 'textarea', label: 'Paragraf Panjang (Textarea)' },
  { value: 'radio', label: 'Pilihan Ganda (Multiple Choice)' },
  { value: 'checkbox', label: 'Kotak Centang (Checkbox)' },
  { value: 'select', label: 'Menu Dropdown (Select)' },
  { value: 'linear_scale', label: 'Skala Linier (Linear Scale)' },
  { value: 'date', label: 'Tanggal (Date)' },
  { value: 'number', label: 'Angka (Number)' },
  { value: 'email', label: 'Alamat Email' },
  { value: 'members', label: 'Daftar Anggota Tim (Repeater)' },
];

const METHOD_BADGE_LABELS = {
  bank_transfer: 'Bank',
  ewallet: 'E-Wallet',
  qris: 'QRIS',
  cash: 'Tunai',
};

const FORM_TYPE_OPTIONS = [
  {
    value: 'payment',
    label: 'Formulir Pembayaran',
    shortLabel: 'Pembayaran',
    icon: 'CreditCard',
    description:
      'Dilengkapi harga satuan, kuantitas, diskon, metode pembayaran (COA), bukti transfer, dan verifikasi Finance.',
  },
  {
    value: 'standard',
    label: 'Formulir Biasa',
    shortLabel: 'Formulir Biasa',
    icon: 'FileText',
    description:
      'Cocok untuk survei, absensi, kuesioner, atau pendaftaran gratis tanpa pengaturan pembayaran & bukti transfer.',
  },
];

export function FormBuilderView({
  initialForm = null,
  paymentMethods = [],
  paymentCoas = [],
  revenueCoas = [],
  discountCoas = [],
}) {
  const router = useRouter();
  const builder = useFormBuilder(
    initialForm,
    paymentMethods,
    paymentCoas,
    revenueCoas,
    discountCoas
  );

  const isEditingMode = Boolean(initialForm?.id);
  const isFormTypeLocked = isEditingMode && Number(initialForm?.total_submissions ?? 0) > 0;
  const hasSelectedFormType = Boolean(builder.formType);
  const isPaymentForm = builder.formType === 'payment';
  const activeFormTypeMeta =
    FORM_TYPE_OPTIONS.find((opt) => opt.value === builder.formType) || FORM_TYPE_OPTIONS[0];
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);
  const typeDropdownRef = useRef(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!typeDropdownOpen) return;
    const handleOutsideClick = (event) => {
      if (typeDropdownRef.current && !typeDropdownRef.current.contains(event.target)) {
        setTypeDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setTypeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [typeDropdownOpen]);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [openMenuIdx, setOpenMenuIdx] = useState(null);
  const [visibleDescKeys, setVisibleDescKeys] = useState(() => {
    const initialSet = new Set();
    for (const f of initialForm?.fields || []) {
      if (f.description && String(f.description).trim()) {
        initialSet.add(f.field_key);
      }
    }
    return initialSet;
  });
  const [toastState, setToastState] = useState({
    open: false,
    type: 'success',
    title: '',
    message: '',
  });
  const [publishedModal, setPublishedModal] = useState({
    open: false,
    publicPath: '',
    title: '',
  });

  const pricingPreview = computeFormPricing({
    unitAmount: builder.unitAmount || '0.00',
    qty: 1,
    discountType: builder.discountType,
    discountValue: builder.discountValue || '0.00',
  });

  const toggleDescriptionVisibility = (fieldKey, index) => {
    setVisibleDescKeys((prev) => {
      const next = new Set(prev);
      if (next.has(fieldKey)) {
        next.delete(fieldKey);
        builder.updateField(index, { description: '' });
      } else {
        next.add(fieldKey);
      }
      return next;
    });
    setOpenMenuIdx(null);
  };

  const handleAddOption = (fieldIndex, currentOptions = []) => {
    builder.updateField(fieldIndex, {
      options: [...currentOptions, `Opsi ${currentOptions.length + 1}`],
    });
  };

  const handleUpdateOption = (fieldIndex, currentOptions = [], optIdx, val) => {
    builder.updateField(fieldIndex, {
      options: currentOptions.map((item, idx) => (idx === optIdx ? val : item)),
    });
  };

  const handleRemoveOption = (fieldIndex, currentOptions = [], optIdx) => {
    if (currentOptions.length <= 1) return;
    builder.updateField(fieldIndex, {
      options: currentOptions.filter((_, idx) => idx !== optIdx),
    });
  };

  const handleAddSubField = (fieldIndex, currentConfig = {}) => {
    const subFields = Array.isArray(currentConfig.sub_fields) ? currentConfig.sub_fields : [];
    const suffix = Date.now().toString().slice(-4);
    builder.updateFieldConfig(fieldIndex, {
      sub_fields: [
        ...subFields,
        {
          key: `sub_${suffix}`,
          label: 'Kolom Anggota Baru',
          type: 'text',
          is_required: true,
          options: [],
        },
      ],
    });
  };

  const handleUpdateSubField = (fieldIndex, currentConfig = {}, subIdx, patch) => {
    const subFields = Array.isArray(currentConfig.sub_fields) ? currentConfig.sub_fields : [];
    builder.updateFieldConfig(fieldIndex, {
      sub_fields: subFields.map((sf, idx) => (idx === subIdx ? { ...sf, ...patch } : sf)),
    });
  };

  const handleRemoveSubField = (fieldIndex, currentConfig = {}, subIdx) => {
    const subFields = Array.isArray(currentConfig.sub_fields) ? currentConfig.sub_fields : [];
    if (subFields.length <= 1) return;
    builder.updateFieldConfig(fieldIndex, {
      sub_fields: subFields.filter((_, idx) => idx !== subIdx),
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await saveDynamicFormAction({
        id: initialForm?.id,
        form_type: builder.formType,
        title: builder.title,
        custom_slug: builder.customSlug || null,
        description_md: builder.descriptionMd,
        header_image_path: builder.headerImagePath,
        header_image_base64: builder.headerImageBase64,
        clear_header_image: builder.clearHeaderImage,
        unit_amount: isPaymentForm ? builder.unitAmount : '0.00',
        enable_qty: isPaymentForm ? builder.enableQty : false,
        allow_variable_qty: isPaymentForm ? builder.enableQty : false,
        max_qty: isPaymentForm && builder.enableQty ? Number(builder.maxQty || 1) : 1,
        require_payment_proof: isPaymentForm ? builder.requirePaymentProof : false,
        discount_type: isPaymentForm ? builder.discountType : 'none',
        discount_value:
          isPaymentForm && builder.discountType !== 'none' ? builder.discountValue : '0.00',
        discount_mode: isPaymentForm ? builder.discountMode : 'accounting',
        discount_coa_id:
          isPaymentForm &&
          builder.discountType !== 'none' &&
          builder.discountMode === 'accounting'
            ? builder.discountCoaId || null
            : null,
        compare_at_amount:
          isPaymentForm && builder.compareAtAmount ? builder.compareAtAmount : null,
        revenue_coa_id: isPaymentForm ? builder.revenueCoaId || null : null,
        allowed_payment_method_ids: isPaymentForm ? builder.allowedPaymentMethodIds : [],
        allowed_payment_coa_ids: isPaymentForm ? builder.allowedPaymentCoaIds : [],
        is_published: builder.isPublished,
        fields: builder.fields,
      });

      if (!res.ok) {
        setFeedback({ type: 'danger', text: res.error });
        setToastState({
          open: true,
          type: 'error',
          title: 'Gagal Menyimpan Formulir',
          message: res.error,
        });
        return;
      }

      const slugUsed = res.form.custom_slug || res.form.short_id;
      const publicPath = `/f/${slugUsed}`;
      const savedTitle = res.form.title || builder.title;

      if (!isEditingMode) {
        builder.reset();
        setVisibleDescKeys(new Set());
      } else {
        builder.markHeaderSaved(res.form.header_image_path || null);
      }

      setPublishedModal({
        open: true,
        publicPath,
        title: savedTitle,
      });

      setToastState({
        open: true,
        type: 'success',
        title: isEditingMode
          ? 'Perubahan Formulir Tersimpan'
          : res.form.is_published
            ? 'Formulir Berhasil Dipublikasikan'
            : 'Formulir Disimpan (Nonaktif)',
        message: `"${savedTitle}" tersimpan pada tautan ${publicPath}.`,
      });

      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPublicLink = async () => {
    if (!publishedModal.publicPath) return;
    try {
      const fullUrl = `${window.location.origin}${publishedModal.publicPath}`;
      await navigator.clipboard.writeText(fullUrl);
      setToastState({
        open: true,
        type: 'success',
        title: 'Tautan Tersalin',
        message: fullUrl,
      });
    } catch {
      // Abaikan apabila clipboard diblokir browser
    }
  };

  let questionCounter = 0;
  let sectionCounter = 1;

  return (
    <>
      {!isEditingMode && !hasSelectedFormType ? (
        <div className="mx-auto max-w-4xl rounded-xl border border-border-strong bg-surface p-6 shadow-sm space-y-5">
          <div className="space-y-1">
            <Badge variant="primary" showDot={false}>
              Langkah 1 · Pilih Jenis Formulir
            </Badge>
            <h2 className="text-base font-bold text-text-primary">
              Pilih Jenis Formulir Sebelum Memulai
            </h2>
            <p className="text-xs text-text-muted">
              Tentukan terlebih dahulu apakah formulir baru ini menggunakan transaksi pembayaran atau hanya pengumpulan data biasa. Setelah dipilih, jenis formulir masih dapat diganti melalui menu dropdown di bar judul atas.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FORM_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => builder.setFormType(opt.value)}
                className="group flex items-start gap-3.5 rounded-xl border border-border-subtle bg-surface p-4 text-left transition-all hover:border-accent hover:bg-surface-muted hover:ring-1 hover:ring-accent cursor-pointer"
              >
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-text-primary group-hover:border-accent group-hover:bg-accent group-hover:text-accent-contrast transition-colors">
                  <Icon name={opt.icon} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-text-primary">{opt.label}</span>
                    <Icon
                      name="ArrowRight"
                      size={15}
                      className="text-text-muted group-hover:text-accent transition-colors"
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-text-muted">
                    {opt.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
      <form onSubmit={handleSave} className="mx-auto max-w-4xl space-y-5">
        {/* DIV 1: STICKY BAR PUBLIKASI + DROPDOWN JENIS FORMULIR (UL/LI) + JUDUL FORMULIR + CUSTOM SLUG */}
        <div className="sticky top-0 z-20 rounded-xl border border-border-strong bg-surface/95 p-4 shadow-sm backdrop-blur space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
            <div ref={typeDropdownRef} className="relative">
              <button
                type="button"
                disabled={isFormTypeLocked}
                aria-haspopup="listbox"
                aria-expanded={typeDropdownOpen}
                onClick={() => !isFormTypeLocked && setTypeDropdownOpen((prev) => !prev)}
                title={
                  isFormTypeLocked
                    ? `Jenis formulir dikunci karena sudah memiliki ${initialForm.total_submissions} responden`
                    : 'Klik untuk mengganti jenis formulir'
                }
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isFormTypeLocked
                    ? 'border-border-subtle bg-surface-muted text-text-muted cursor-not-allowed'
                    : 'border-border-strong bg-surface-muted text-text-primary hover:border-accent cursor-pointer'
                }`}
              >
                <Icon name={activeFormTypeMeta.icon} size={14} />
                <span>Jenis: {activeFormTypeMeta.label}</span>
                {!isFormTypeLocked && (
                  <Icon
                    name="ChevronDown"
                    size={14}
                    className={`transition-transform ${typeDropdownOpen ? 'rotate-180' : ''}`}
                  />
                )}
              </button>

              {typeDropdownOpen && !isFormTypeLocked && (
                <ul
                  role="listbox"
                  aria-label="Pilih Jenis Formulir"
                  className="absolute left-0 top-full z-30 mt-1.5 w-72 rounded-xl border border-border-strong bg-surface p-1.5 shadow-lg space-y-1"
                >
                  {FORM_TYPE_OPTIONS.map((opt) => {
                    const isSelected = builder.formType === opt.value;
                    return (
                      <li key={opt.value} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          onClick={() => {
                            builder.setFormType(opt.value);
                            setTypeDropdownOpen(false);
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-surface-muted text-text-primary ring-1 ring-accent'
                              : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                              isSelected
                                ? 'border-accent bg-accent text-accent-contrast'
                                : 'border-border-subtle bg-surface text-text-secondary'
                            }`}
                          >
                            <Icon name={opt.icon} size={14} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-text-primary">
                                {opt.label}
                              </span>
                              {isSelected && <Icon name="Check" size={13} className="text-accent" />}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-text-muted">
                              {opt.description}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {isFormTypeLocked ? (
              <span className="text-[11px] text-text-muted">
                Jenis formulir dikunci ({initialForm.total_submissions} responden terdaftar)
              </span>
            ) : (
              <span className="text-[11px] text-text-muted">
                Ubah jenis formulir kapan saja melalui dropdown di samping
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Input
                label="Judul Formulir"
                required
                placeholder="Contoh: Pendaftaran Lomba & Workshop 2026"
                value={builder.title}
                onChange={(e) => builder.setTitle(e.target.value)}
              />
            </div>

            <div className="lg:col-span-4">
              <Input
                label="Custom Slug URL (Opsional)"
                placeholder="workshop-audit-2026"
                value={builder.customSlug}
                onChange={(e) => builder.setCustomSlug(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-3 lg:justify-end">
              <label className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-muted px-2.5 py-2 text-xs font-medium text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={builder.isPublished}
                  onChange={(e) => builder.setIsPublished(e.target.checked)}
                  className="h-3.5 w-3.5 accent-accent"
                />
                <span>{builder.isPublished ? 'Aktif' : 'Nonaktif'}</span>
              </label>

              <Button type="submit" loading={saving}>
                <Icon name="Save" size={15} />
                <span>{isEditingMode ? 'Simpan Perubahan' : 'Simpan & Publikasikan'}</span>
              </Button>
            </div>
          </div>

          {feedback.text && (
            <p
              className={`mt-2 text-xs font-medium ${
                feedback.type === 'success' ? 'text-text-primary' : 'text-danger'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>

        {/* DIV 2: HEADER GAMBAR (CROP) & DESKRIPSI FORMULIR */}
        <div className="overflow-hidden rounded-xl border border-border-subtle border-t-4 border-t-accent bg-surface p-5 space-y-4">
          <FormHeaderImageCropper
            previewUrl={builder.headerPreviewUrl}
            onCroppedBase64={builder.selectCroppedHeader}
            onRemoveImage={builder.removeHeaderImage}
          />

          <div className="border-t border-border-subtle pt-4">
            <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
              Deskripsi Formulir (Mendukung Markdown Aman)
            </label>
            <textarea
              rows={3}
              value={builder.descriptionMd}
              onChange={(e) => builder.setDescriptionMd(e.target.value)}
              placeholder="Tuliskan deskripsi acara, ketentuan pendaftaran, dan petunjuk pembayaran..."
              className="w-full rounded-lg border border-border-strong bg-surface p-3 text-sm text-text-primary focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* DIV 3: PENGATURAN HARGA, DISKON MARKETING/AKUNTANSI, QTY, BUKTI TRANSFER & METODE PEMBAYARAN (KHUSUS FORMULIR PEMBAYARAN) */}
        {isPaymentForm && (
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
            <div>
              <h2 className="text-sm font-bold text-text-primary">
                Pengaturan Pembayaran, Kuantitas, Bukti Transfer & Diskon
              </h2>
              <p className="text-[11px] text-text-muted">
                Terhubung otomatis ke Master Metode Pembayaran & Bagan Akun (COA) Akuntansi
              </p>
            </div>
            <Link href="/accounting/payment-methods">
              <Button type="button" variant="secondary" size="sm">
                <Icon name="CreditCard" size={13} />
                <span>Kelola Metode Pembayaran</span>
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Nominal Harga Satuan (Rp)"
              type="number"
              min={0}
              step="0.01"
              required
              value={builder.unitAmount}
              onChange={(e) => builder.setUnitAmount(e.target.value)}
            />
            <Select
              label="Akun Pendapatan (COA Kredit)"
              value={builder.revenueCoaId}
              options={revenueCoas.map((c) => ({
                value: c.id,
                label: `${c.code} — ${c.name}`,
              }))}
              onChange={(e) => builder.setRevenueCoaId(e.target.value)}
            />
          </div>

          {/* Toggle Qty & Toggle Bukti Transfer */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border-subtle bg-surface-muted p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={builder.enableQty}
                  onChange={(e) => builder.setEnableQty(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                <span>Gunakan Pilihan Kuantitas (Qty)</span>
              </label>
              <p className="text-[11px] text-text-muted">
                Matikan jika pendaftaran hanya untuk 1 tim / 1 paket tetap (Qty otomatis = 1 dan tidak tampil ke responden).
              </p>
              {builder.enableQty && (
                <Input
                  label="Batas Maksimal Qty"
                  type="number"
                  min={1}
                  max={1000}
                  value={builder.maxQty}
                  onChange={(e) => builder.setMaxQty(e.target.value)}
                />
              )}
            </div>

            <div className="rounded-lg border border-border-subtle bg-surface-muted p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={builder.requirePaymentProof}
                  onChange={(e) => builder.setRequirePaymentProof(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                <span>Wajibkan Upload Bukti Transfer</span>
              </label>
              <p className="text-[11px] text-text-muted">
                Matikan jika formulir bersifat pembayaran tunai di tempat, gratis, atau tidak memerlukan unggahan bukti bayar.
              </p>
            </div>
          </div>

          {/* Pengaturan Diskon / Marketing */}
          <div className="rounded-lg border border-border-subtle bg-surface-muted p-3.5 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label="Pengaturan Diskon / Promo"
                value={builder.discountType}
                options={[
                  { value: 'none', label: 'Harga Tetap (Tanpa Diskon)' },
                  { value: 'percentage', label: 'Potongan Persentase (%)' },
                  { value: 'fixed', label: 'Potongan Nominal (Rp)' },
                ]}
                onChange={(e) => builder.setDiscountType(e.target.value)}
              />

              {builder.discountType !== 'none' && (
                <>
                  <Input
                    label={
                      builder.discountType === 'percentage'
                        ? 'Besaran Diskon (%)'
                        : 'Nominal Potongan (Rp)'
                    }
                    type="number"
                    min={0}
                    max={builder.discountType === 'percentage' ? 100 : undefined}
                    step="0.01"
                    value={builder.discountValue}
                    onChange={(e) => builder.setDiscountValue(e.target.value)}
                  />

                  <Select
                    label="Perlakuan Jurnal Diskon"
                    value={builder.discountMode}
                    options={[
                      {
                        value: 'accounting',
                        label: 'Diskon Akuntansi Riil (Masuk Jurnal Diskon)',
                      },
                      {
                        value: 'marketing_only',
                        label: 'Marketing Saja (Tanpa Akun Diskon di Jurnal)',
                      },
                    ]}
                    onChange={(e) => builder.setDiscountMode(e.target.value)}
                  />
                </>
              )}
            </div>

            {builder.discountType !== 'none' && builder.discountMode === 'accounting' && (
              <Select
                label="Akun COA Potongan / Diskon (Debit Kontra-Pendapatan saat Verifikasi)"
                value={builder.discountCoaId}
                options={discountCoas.map((c) => ({
                  value: c.id,
                  label: `${c.code} — ${c.name}`,
                }))}
                onChange={(e) => builder.setDiscountCoaId(e.target.value)}
              />
            )}

            {builder.discountType !== 'none' && pricingPreview.hasDiscount && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-strong bg-surface px-3 py-2 text-xs">
                <span className="text-text-secondary">
                  Simulasi per 1 Qty:{' '}
                  <span className="line-through text-text-muted">
                    {formatCurrencyIDR(pricingPreview.grossAmount)}
                  </span>{' '}
                  − Diskon {formatCurrencyIDR(pricingPreview.discountAmount)}
                </span>
                <strong className="font-mono text-text-primary">
                  Bayar Bersih: {formatCurrencyIDR(pricingPreview.netAmount)}
                </strong>
              </div>
            )}
          </div>

          {/* Pilihan Metode Pembayaran dari Tabel Master Metode Pembayaran */}
          <div>
            <p className="mb-2 text-xs font-semibold text-text-secondary">
              Metode Pembayaran yang Diizinkan (Diambil dari Master Metode Pembayaran Akuntansi):
            </p>
            {paymentMethods.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {paymentMethods.map((pm) => (
                  <label
                    key={pm.id}
                    className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2.5 text-xs cursor-pointer hover:border-border-strong"
                  >
                    <input
                      type="checkbox"
                      checked={builder.allowedPaymentMethodIds.includes(pm.id)}
                      onChange={() => builder.togglePaymentMethodId(pm.id)}
                      className="mt-0.5 h-4 w-4 accent-accent"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-text-primary">{pm.name}</span>
                        <Badge variant="neutral" showDot={false}>
                          {METHOD_BADGE_LABELS[pm.method_type] || pm.method_type}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-text-muted truncate">
                        {pm.method_type === 'cash'
                          ? 'Pembayaran Tunai'
                          : pm.method_type === 'qris'
                            ? 'Gambar QRIS tersedia'
                            : `${pm.account_number || '-'}${pm.account_holder ? ` (${pm.account_holder})` : ''}`}{' '}
                        · COA {pm.coa_code}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            ) : paymentCoas.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[11px] text-text-muted">
                  Tabel Metode Pembayaran belum diisi. Anda dapat mengaturnya di halaman{' '}
                  <Link href="/accounting/payment-methods" className="text-accent underline">
                    Metode Pembayaran Akuntansi
                  </Link>{' '}
                  agar memiliki nomor rekening / E-Wallet / QRIS. Sementara menggunakan fallback COA:
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {paymentCoas.map((coa) => (
                    <label
                      key={coa.id}
                      className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={builder.allowedPaymentCoaIds.includes(coa.id)}
                        onChange={() => builder.togglePaymentCoaId(coa.id)}
                        className="h-4 w-4 accent-accent"
                      />
                      <span className="font-medium text-text-primary">
                        {coa.code} — {coa.name}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-border-strong bg-surface-muted p-3 text-xs text-text-muted">
                Belum ada Metode Pembayaran aktif. Silakan tambahkan terlebih dahulu di menu Akuntansi → Metode Pembayaran.
              </p>
            )}
          </div>
        </div>
        )}

        {/* DIV-DIV DAFTAR PERTANYAAN & SECTION ALA GOOGLE FORMS */}
        <div className="space-y-4">
          {builder.fields.map((fld, idx) => {
            const isSection = fld.field_type === 'section';
            if (isSection) {
              sectionCounter += 1;
            } else {
              questionCounter += 1;
            }

            const isFocused = activeCardIdx === idx;
            const cfg = fld.config || {};
            const subFields = Array.isArray(cfg.sub_fields) ? cfg.sub_fields : [];
            const isChoiceType =
              fld.field_type === 'radio' ||
              fld.field_type === 'checkbox' ||
              fld.field_type === 'select';
            const showDescInput =
              visibleDescKeys.has(fld.field_key) || Boolean(fld.description);

            return (
              <div
                key={fld.field_key}
                onClick={() => setActiveCardIdx(idx)}
                className={`relative rounded-xl border bg-surface transition-all ${
                  isSection
                    ? 'border-border-strong border-t-4 border-t-accent p-5'
                    : isFocused
                      ? 'border-border-strong border-l-4 border-l-accent p-5 shadow-sm'
                      : 'border-border-subtle p-5 hover:border-border-strong'
                }`}
              >
                {isSection ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="primary">Bagian / Halaman #{sectionCounter}</Badge>
                      <span className="text-[11px] text-text-muted">
                        Memisahkan formulir menjadi halaman berikutnya
                      </span>
                    </div>
                    <Input
                      label="Judul Bagian / Section"
                      required
                      placeholder="Contoh: Data Anggota & Dokumen Pendukung"
                      value={fld.label}
                      onChange={(e) => builder.updateField(idx, { label: e.target.value })}
                    />
                    <Input
                      label="Deskripsi Bagian (Opsional)"
                      placeholder="Penjelasan singkat untuk bagian halaman ini..."
                      value={fld.description || ''}
                      onChange={(e) => builder.updateField(idx, { description: e.target.value })}
                    />
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {/* Baris Atas: Judul Pertanyaan + Pilihan Tipe Pertanyaan */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-8">
                        <Input
                          label={`Pertanyaan #${questionCounter}`}
                          required
                          placeholder="Tuliskan pertanyaan di sini..."
                          value={fld.label}
                          onChange={(e) => builder.updateField(idx, { label: e.target.value })}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <Select
                          label="Tipe Pertanyaan"
                          value={fld.field_type}
                          options={QUESTION_TYPE_OPTIONS}
                          onChange={(e) => builder.changeFieldType(idx, e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Deskripsi Opsional (Diaktifkan via tombol titik tiga) */}
                    {showDescInput && (
                      <Input
                        label="Deskripsi / Keterangan Tambahan Pertanyaan"
                        placeholder="Tuliskan petunjuk pengisian untuk pertanyaan ini..."
                        value={fld.description || ''}
                        onChange={(e) =>
                          builder.updateField(idx, { description: e.target.value })
                        }
                      />
                    )}

                    {/* Placeholder untuk tipe input teks/angka/email/paragraf */}
                    {(fld.field_type === 'text' ||
                      fld.field_type === 'textarea' ||
                      fld.field_type === 'number' ||
                      fld.field_type === 'email') && (
                      <Input
                        label="Teks Petunjuk Dalam Kolom (Placeholder Opsional)"
                        placeholder="Contoh: Masukkan jawaban singkat..."
                        value={fld.placeholder || ''}
                        onChange={(e) =>
                          builder.updateField(idx, { placeholder: e.target.value })
                        }
                      />
                    )}

                    {/* Pratinjau Tipe Tanggal */}
                    {fld.field_type === 'date' && (
                      <div className="inline-flex items-center gap-2 rounded-md border border-dashed border-border-strong bg-surface-muted px-3 py-2 text-xs text-text-muted">
                        <Icon name="Calendar" size={14} />
                        <span>Responden akan memilih tanggal (Hari / Bulan / Tahun)</span>
                      </div>
                    )}

                    {/* Editor Opsi untuk Pilihan Ganda (Radio), Checkbox & Dropdown */}
                    {isChoiceType && (
                      <div className="space-y-2 rounded-lg border border-border-subtle bg-surface-muted p-3">
                        <p className="text-xs font-semibold text-text-secondary">
                          Daftar Pilihan Jawaban:
                        </p>
                        {(fld.options || []).map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <span className="text-text-muted">
                              {fld.field_type === 'radio' ? (
                                <Icon name="Circle" size={14} />
                              ) : fld.field_type === 'checkbox' ? (
                                <Icon name="Square" size={14} />
                              ) : (
                                <span className="font-mono text-xs">{optIdx + 1}.</span>
                              )}
                            </span>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                handleUpdateOption(idx, fld.options || [], optIdx, e.target.value)
                              }
                              placeholder={`Opsi ${optIdx + 1}`}
                              className="h-8 flex-1 rounded-md border border-border-strong bg-surface px-2.5 text-xs text-text-primary focus:border-accent focus:outline-none"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={(fld.options || []).length <= 1}
                              onClick={() => handleRemoveOption(idx, fld.options || [], optIdx)}
                              title="Hapus opsi"
                            >
                              <Icon name="X" size={14} />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleAddOption(idx, fld.options || [])}
                        >
                          <Icon name="Plus" size={13} />
                          <span>Tambah Opsi</span>
                        </Button>
                      </div>
                    )}

                    {/* Editor Skala Linier (Linear Scale) */}
                    {fld.field_type === 'linear_scale' && (
                      <div className="rounded-lg border border-border-subtle bg-surface-muted p-3.5 space-y-3">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <Select
                            label="Mulai Dari"
                            value={String(cfg.min_scale ?? 1)}
                            options={[
                              { value: '0', label: '0' },
                              { value: '1', label: '1' },
                            ]}
                            onChange={(e) =>
                              builder.updateFieldConfig(idx, {
                                min_scale: Number(e.target.value),
                              })
                            }
                          />
                          <Select
                            label="Sampai Dengan"
                            value={String(cfg.max_scale ?? 5)}
                            options={[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({
                              value: String(n),
                              label: String(n),
                            }))}
                            onChange={(e) =>
                              builder.updateFieldConfig(idx, {
                                max_scale: Number(e.target.value),
                              })
                            }
                          />
                          <Input
                            label={`Label Nilai ${cfg.min_scale ?? 1} (Opsional)`}
                            placeholder="Kurang Puas"
                            value={cfg.min_label || ''}
                            onChange={(e) =>
                              builder.updateFieldConfig(idx, { min_label: e.target.value })
                            }
                          />
                          <Input
                            label={`Label Nilai ${cfg.max_scale ?? 5} (Opsional)`}
                            placeholder="Sangat Puas"
                            value={cfg.max_label || ''}
                            onChange={(e) =>
                              builder.updateFieldConfig(idx, { max_label: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Editor Daftar Anggota (Repeater) */}
                    {fld.field_type === 'members' && (
                      <div className="rounded-lg border border-border-strong bg-surface-muted p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-text-primary">
                            Konfigurasi Sub-Input Anggota (Repeater)
                          </p>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleAddSubField(idx, cfg)}
                          >
                            <Icon name="Plus" size={13} />
                            <span>Tambah Kolom Anggota</span>
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Input
                            label="Minimal Anggota"
                            type="number"
                            min={0}
                            max={100}
                            value={cfg.min_members ?? 1}
                            onChange={(e) =>
                              builder.updateFieldConfig(idx, {
                                min_members: Number(e.target.value || 0),
                              })
                            }
                          />
                          <Input
                            label="Batas Maksimal Anggota"
                            type="number"
                            min={1}
                            max={100}
                            value={cfg.max_members ?? 5}
                            onChange={(e) =>
                              builder.updateFieldConfig(idx, {
                                max_members: Number(e.target.value || 1),
                              })
                            }
                          />
                        </div>

                        <div className="space-y-2">
                          {subFields.map((sf, sfIdx) => (
                            <div
                              key={sf.key}
                              className="grid grid-cols-1 gap-2 rounded border border-border-subtle bg-surface p-2.5 sm:grid-cols-12"
                            >
                              <div className="sm:col-span-5">
                                <Input
                                  label={`Label Kolom #${sfIdx + 1}`}
                                  value={sf.label}
                                  onChange={(e) =>
                                    handleUpdateSubField(idx, cfg, sfIdx, {
                                      label: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <Select
                                  label="Tipe Input"
                                  value={sf.type || 'text'}
                                  options={[
                                    { value: 'text', label: 'Teks' },
                                    { value: 'number', label: 'Angka' },
                                    { value: 'email', label: 'Email' },
                                    { value: 'select', label: 'Pilihan' },
                                  ]}
                                  onChange={(e) =>
                                    handleUpdateSubField(idx, cfg, sfIdx, {
                                      type: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="sm:col-span-3 flex items-end pb-1.5">
                                <label className="inline-flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(sf.is_required)}
                                    onChange={(e) =>
                                      handleUpdateSubField(idx, cfg, sfIdx, {
                                        is_required: e.target.checked,
                                      })
                                    }
                                    className="h-3.5 w-3.5 accent-accent"
                                  />
                                  <span>Wajib</span>
                                </label>
                              </div>
                              <div className="sm:col-span-1 flex items-end justify-end">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={subFields.length <= 1}
                                  onClick={() => handleRemoveSubField(idx, cfg, sfIdx)}
                                >
                                  <Icon name="Trash2" size={14} className="text-danger" />
                                </Button>
                              </div>

                              {sf.type === 'select' && (
                                <div className="sm:col-span-12">
                                  <Input
                                    label="Opsi Pilihan Anggota (Pisahkan dengan koma)"
                                    value={(sf.options || []).join(', ')}
                                    onChange={(e) =>
                                      handleUpdateSubField(idx, cfg, sfIdx, {
                                        options: e.target.value
                                          .split(',')
                                          .map((s) => s.trim())
                                          .filter(Boolean),
                                      })
                                    }
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* FOOTER AKSI DIV PERTANYAAN: NAIK/TURUN, DUPLIKAT, HAPUS, WAJIB & MENU TITIK TIGA */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0}
                      title="Naikkan posisi"
                      onClick={() => builder.moveFieldUp(idx)}
                    >
                      <Icon name="ArrowUp" size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === builder.fields.length - 1}
                      title="Turunkan posisi"
                      onClick={() => builder.moveFieldDown(idx)}
                    >
                      <Icon name="ArrowDown" size={14} />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Duplikat pertanyaan/bagian"
                      onClick={() => builder.duplicateField(idx)}
                    >
                      <Icon name="Copy" size={14} />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={builder.fields.length <= 1}
                      title="Hapus pertanyaan/bagian"
                      onClick={() => builder.removeField(idx)}
                    >
                      <Icon name="Trash2" size={14} className="text-danger" />
                    </Button>

                    {!isSection && (
                      <>
                        <span className="mx-1 h-4 w-px bg-border-subtle" />
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(fld.is_required)}
                            onChange={(e) =>
                              builder.updateField(idx, { is_required: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-accent"
                          />
                          <span>Wajib</span>
                        </label>
                      </>
                    )}

                    {/* Tombol Titik Tiga (Opsi Tambahan: Deskripsi & Sisipkan di Bawah) */}
                    <div className="relative">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Opsi lainnya"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuIdx((prev) => (prev === idx ? null : idx));
                        }}
                      >
                        <Icon name="MoreVertical" size={15} />
                      </Button>

                      {openMenuIdx === idx && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 bottom-9 z-30 w-56 rounded-lg border border-border-strong bg-elevated py-1 text-xs shadow-md"
                        >
                          {!isSection && (
                            <button
                              type="button"
                              onClick={() => toggleDescriptionVisibility(fld.field_key, idx)}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-text-primary hover:bg-surface-muted cursor-pointer"
                            >
                              <Icon
                                name={showDescInput ? 'CheckSquare' : 'Square'}
                                size={13}
                                className="text-accent"
                              />
                              <span>
                                {showDescInput
                                  ? 'Sembunyikan Deskripsi'
                                  : 'Tambah Deskripsi Pertanyaan'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              builder.addField('text', idx);
                              setOpenMenuIdx(null);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-text-primary hover:bg-surface-muted cursor-pointer"
                          >
                            <Icon name="PlusCircle" size={13} />
                            <span>Sisipkan Pertanyaan di Bawah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              builder.addField('section', idx);
                              setOpenMenuIdx(null);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-text-primary hover:bg-surface-muted cursor-pointer"
                          >
                            <Icon name="SplitSquareVertical" size={13} />
                            <span>Sisipkan Section / Halaman Baru</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* BAR TOMBOL TAMBAH PERTANYAAN & TAMBAH SECTION / HALAMAN */}
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-dashed border-border-strong bg-surface p-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => builder.addField('text')}
          >
            <Icon name="Plus" size={15} />
            <span>Tambah Pertanyaan</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => builder.addField('section')}
          >
            <Icon name="Rows3" size={15} />
            <span>Tambah Section / Halaman</span>
          </Button>
        </div>
      </form>
      )}

      {/* Pop-up Notifikasi Berhasil Disimpan & Dipublikasikan */}
      <Modal
        open={publishedModal.open}
        onClose={() => setPublishedModal({ open: false, publicPath: '', title: '' })}
        title="Formulir Berhasil Disimpan"
        description="Formulir telah diperbarui dan siap dikelola."
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={handleCopyPublicLink}>
              <Icon name="Copy" size={13} />
              <span>Salin Tautan</span>
            </Button>
            <Link href={publishedModal.publicPath || '/form'} target="_blank">
              <Button variant="secondary" size="sm">
                <Icon name="ExternalLink" size={13} />
                <span>Buka Formulir</span>
              </Button>
            </Link>
            <Button
              size="sm"
              onClick={() => setPublishedModal({ open: false, publicPath: '', title: '' })}
            >
              Selesai
            </Button>
          </>
        }
      >
        <div className="space-y-2.5 text-xs">
          <p className="text-text-secondary">
            Formulir <strong className="text-text-primary">{publishedModal.title}</strong> terdaftar pada alamat:
          </p>
          <div className="rounded-md border border-border-strong bg-surface-muted px-3 py-2 font-mono text-accent">
            {publishedModal.publicPath}
          </div>
        </div>
      </Modal>

      <Toast
        open={toastState.open}
        type={toastState.type}
        title={toastState.title}
        message={toastState.message}
        onClose={() => setToastState((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}

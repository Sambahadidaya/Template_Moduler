'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { MarkdownViewer } from '@/components/data-display/MarkdownViewer';
import { computeFormPricing, formatCurrencyIDR } from '@/lib/currency';
import { PaymentProofUploader } from './PaymentProofUploader';
import { MembersRepeater } from './MembersRepeater';
import { splitFieldsIntoSections, validateDynamicAnswers } from '../schemas/form.schema';
import { submitPublicFormAction } from '../actions/public-submit.action';

export function PublicFormRenderer({ form, slug }) {
  const router = useRouter();
  const sections = useMemo(() => splitFieldsIntoSections(form?.fields || []), [form?.fields]);
  const [currentSectionIdx, setCurrentSectionIdx] = useState(0);

  const [respondentName, setRespondentName] = useState('');
  const [respondentEmail, setRespondentEmail] = useState('');
  const [qty, setQty] = useState('1');
  const [selectedMethodId, setSelectedMethodId] = useState(
    form?.paymentOptions?.[0]?.id || ''
  );
  const [answers, setAnswers] = useState({});
  const [proofBase64, setProofBase64] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [downloadingQris, setDownloadingQris] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isStandardForm = form?.form_type === 'standard';
  const enableQty = isStandardForm ? false : Boolean(form?.enable_qty);
  const requireProof = isStandardForm
    ? false
    : typeof form?.require_payment_proof === 'boolean'
      ? form.require_payment_proof
      : true;
  const effectiveQty = enableQty ? Math.max(1, Number(qty || 1)) : 1;

  const pricing = useMemo(
    () =>
      computeFormPricing({
        unitAmount: form?.unit_amount || '0.00',
        qty: effectiveQty,
        discountType: form?.discount_type || 'none',
        discountValue: form?.discount_value || '0.00',
      }),
    [effectiveQty, form?.discount_type, form?.discount_value, form?.unit_amount]
  );

  const selectedMethod = useMemo(
    () =>
      (form?.paymentOptions || []).find((m) => m.id === selectedMethodId) ||
      form?.paymentOptions?.[0] ||
      null,
    [form?.paymentOptions, selectedMethodId]
  );

  const isLastSection = currentSectionIdx >= sections.length - 1;
  const activeSection = sections[currentSectionIdx] || {
    title: '',
    description: '',
    fields: [],
  };

  const handleCopyAccountNumber = async () => {
    if (!selectedMethod?.account_number) return;
    try {
      await navigator.clipboard.writeText(selectedMethod.account_number);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      // Abaikan jika browser menolak akses clipboard
    }
  };

  const handleDownloadQris = () => {
    if (!selectedMethod?.qris_signed_url) return;
    setDownloadingQris(true);
    try {
      const link = document.createElement('a');
      link.href = selectedMethod.qris_signed_url;
      link.download = `QRIS-${(selectedMethod.name || 'pembayaran')
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-')}.webp`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      setDownloadingQris(false);
    }
  };

  const toggleCheckboxOption = (fieldKey, optValue) => {
    setAnswers((prev) => {
      const currentArr = Array.isArray(prev[fieldKey]) ? prev[fieldKey] : [];
      const nextArr = currentArr.includes(optValue)
        ? currentArr.filter((v) => v !== optValue)
        : [...currentArr, optValue];
      return { ...prev, [fieldKey]: nextArr };
    });
  };

  const handleNextSection = () => {
    setErrorMsg('');
    if (currentSectionIdx === 0 && respondentName.trim().length < 2) {
      setErrorMsg('Nama lengkap responden wajib diisi minimal 2 karakter.');
      return;
    }

    const sectionValidation = validateDynamicAnswers(activeSection.fields || [], answers);
    if (!sectionValidation.valid) {
      setErrorMsg(sectionValidation.error);
      return;
    }

    setCurrentSectionIdx((prev) => Math.min(sections.length - 1, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrevSection = () => {
    setErrorMsg('');
    setCurrentSectionIdx((prev) => Math.max(0, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isLastSection) {
      handleNextSection();
      return;
    }

    if (respondentName.trim().length < 2) {
      setErrorMsg('Nama lengkap responden wajib diisi.');
      return;
    }

    const dynamicCheck = validateDynamicAnswers(form?.fields || [], answers);
    if (!dynamicCheck.valid) {
      setErrorMsg(dynamicCheck.error);
      return;
    }

    if (requireProof && !proofBase64) {
      setErrorMsg('Mohon unggah bukti pembayaran terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPublicFormAction({
        form_id: form.id,
        respondent_name: respondentName,
        respondent_email: respondentEmail,
        payment_method_id: isStandardForm
          ? null
          : selectedMethod?.is_legacy_coa
            ? null
            : selectedMethod?.id || null,
        payment_coa_id: isStandardForm
          ? null
          : selectedMethod?.coa_id || selectedMethod?.id || null,
        qty: isStandardForm ? 1 : effectiveQty,
        answers,
        proof_base64: isStandardForm ? '' : proofBase64 || '',
      });

      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal mengirim formulir.');
        return;
      }

      router.push(`/f/${slug}/success`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Banner Header Formulir (Jika Ada) */}
      {form?.header_signed_url && (
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={form.header_signed_url}
            alt={form.title}
            className="aspect-[4/1] w-full object-cover"
          />
        </div>
      )}

      {/* Kartu Judul & Deskripsi Formulir */}
      <Card>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="primary">Formulir Resmi</Badge>
              {sections.length > 1 && (
                <Badge variant="neutral" showDot={false}>
                  Halaman {currentSectionIdx + 1} dari {sections.length}
                </Badge>
              )}
            </div>
            {!isStandardForm && (
              <div className="text-right">
                {pricing.hasDiscount ? (
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="text-text-muted line-through">
                      {formatCurrencyIDR(form?.unit_amount || 0)}
                    </span>
                    <span className="font-bold text-accent">
                      {formatCurrencyIDR(
                        computeFormPricing({
                          unitAmount: form?.unit_amount || 0,
                          qty: 1,
                          discountType: form?.discount_type,
                          discountValue: form?.discount_value,
                        }).netAmount
                      )}
                    </span>
                  </div>
                ) : (
                  <span className="font-mono text-xs font-semibold text-accent">
                    Biaya: {formatCurrencyIDR(form?.unit_amount || 0)}
                  </span>
                )}
              </div>
            )}
          </div>

          <h1 className="text-xl font-bold text-text-primary">{form?.title}</h1>
          <MarkdownViewer content={form?.description_md} />
        </div>
      </Card>

      {/* Kartu Pertanyaan per Section */}
      <Card
        title={activeSection.title || 'Identitas & Pertanyaan'}
        subtitle={activeSection.description || undefined}
      >
        <div className="space-y-4">
          {currentSectionIdx === 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pb-2 border-b border-border-subtle">
              <Input
                label="Nama Lengkap Responden"
                required
                placeholder="Sesuai identitas resmi"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
              />
              <Input
                label="Alamat Email (Opsional)"
                type="email"
                placeholder="nama@domain.id"
                value={respondentEmail}
                onChange={(e) => setRespondentEmail(e.target.value)}
              />
            </div>
          )}

          {(activeSection.fields || []).map((fld) => {
            const cfg = fld.config || {};
            const fieldDesc = fld.description ? (
              <p className="mb-1.5 text-[11px] text-text-muted">{fld.description}</p>
            ) : null;

            if (fld.field_type === 'members') {
              return (
                <div key={fld.field_key} className="space-y-1">
                  {fieldDesc}
                  <MembersRepeater
                    field={fld}
                    value={answers[fld.field_key] || []}
                    onChange={(nextRows) =>
                      setAnswers((p) => ({ ...p, [fld.field_key]: nextRows }))
                    }
                  />
                </div>
              );
            }

            if (fld.field_type === 'select') {
              return (
                <div key={fld.field_key}>
                  <Select
                    label={fld.label}
                    required={fld.is_required}
                    value={answers[fld.field_key] ?? ''}
                    options={[
                      { value: '', label: '— Pilih salah satu —' },
                      ...(fld.options || []).map((opt) => ({ value: opt, label: opt })),
                    ]}
                    onChange={(e) =>
                      setAnswers((p) => ({ ...p, [fld.field_key]: e.target.value }))
                    }
                  />
                  {fld.description && (
                    <p className="mt-1 text-[11px] text-text-muted">{fld.description}</p>
                  )}
                </div>
              );
            }

            if (fld.field_type === 'radio') {
              return (
                <div key={fld.field_key} className="space-y-2">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary">
                      {fld.label}
                      {fld.is_required && <span className="ml-1 text-danger">*</span>}
                    </label>
                    {fieldDesc}
                  </div>
                  <div className="space-y-1.5">
                    {(fld.options || []).map((opt) => (
                      <label
                        key={opt}
                        className="flex items-center gap-2.5 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs text-text-primary cursor-pointer hover:border-border-strong"
                      >
                        <input
                          type="radio"
                          name={fld.field_key}
                          value={opt}
                          checked={answers[fld.field_key] === opt}
                          onChange={() =>
                            setAnswers((p) => ({ ...p, [fld.field_key]: opt }))
                          }
                          className="h-4 w-4 accent-accent"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            }

            if (fld.field_type === 'checkbox') {
              const selectedArr = Array.isArray(answers[fld.field_key])
                ? answers[fld.field_key]
                : [];
              return (
                <div key={fld.field_key} className="space-y-2">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary">
                      {fld.label}
                      {fld.is_required && <span className="ml-1 text-danger">*</span>}
                    </label>
                    {fieldDesc}
                  </div>
                  <div className="space-y-1.5">
                    {(fld.options || []).map((opt) => (
                      <label
                        key={opt}
                        className="flex items-center gap-2.5 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs text-text-primary cursor-pointer hover:border-border-strong"
                      >
                        <input
                          type="checkbox"
                          checked={selectedArr.includes(opt)}
                          onChange={() => toggleCheckboxOption(fld.field_key, opt)}
                          className="h-4 w-4 accent-accent"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            }

            if (fld.field_type === 'linear_scale') {
              const minS = Number(cfg.min_scale ?? 1);
              const maxS = Number(cfg.max_scale ?? 5);
              const scaleNumbers = [];
              for (let n = minS; n <= maxS; n += 1) {
                scaleNumbers.push(n);
              }
              const currentScale = answers[fld.field_key];

              return (
                <div key={fld.field_key} className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary">
                      {fld.label}
                      {fld.is_required && <span className="ml-1 text-danger">*</span>}
                    </label>
                    {fieldDesc}
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-surface-muted p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {cfg.min_label && (
                        <span className="text-[11px] font-medium text-text-muted">
                          {cfg.min_label}
                        </span>
                      )}
                      <div className="flex flex-1 flex-wrap items-center justify-center gap-2">
                        {scaleNumbers.map((num) => {
                          const isSelected = String(currentScale) === String(num);
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() =>
                                setAnswers((p) => ({ ...p, [fld.field_key]: num }))
                              }
                              className={`flex h-9 w-9 items-center justify-center rounded-md border font-mono text-xs font-semibold transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-accent bg-accent text-accent-contrast'
                                  : 'border-border-strong bg-surface text-text-primary hover:bg-surface-muted'
                              }`}
                            >
                              {num}
                            </button>
                          );
                        })}
                      </div>
                      {cfg.max_label && (
                        <span className="text-[11px] font-medium text-text-muted">
                          {cfg.max_label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            if (fld.field_type === 'textarea') {
              return (
                <div key={fld.field_key}>
                  <label className="mb-1 block text-xs font-semibold text-text-secondary">
                    {fld.label}
                    {fld.is_required && <span className="ml-1 text-danger">*</span>}
                  </label>
                  {fieldDesc}
                  <textarea
                    rows={3}
                    required={fld.is_required}
                    placeholder={fld.placeholder || ''}
                    value={answers[fld.field_key] || ''}
                    onChange={(e) =>
                      setAnswers((p) => ({ ...p, [fld.field_key]: e.target.value }))
                    }
                    className="w-full rounded-lg border border-border-strong bg-surface p-3 text-sm text-text-primary focus:border-accent focus:outline-none"
                  />
                </div>
              );
            }

            const inputType =
              fld.field_type === 'number'
                ? 'number'
                : fld.field_type === 'email'
                  ? 'email'
                  : fld.field_type === 'date'
                    ? 'date'
                    : 'text';

            return (
              <div key={fld.field_key}>
                <Input
                  label={fld.label}
                  type={inputType}
                  required={fld.is_required}
                  placeholder={fld.placeholder}
                  value={answers[fld.field_key] || ''}
                  onChange={(e) =>
                    setAnswers((p) => ({ ...p, [fld.field_key]: e.target.value }))
                  }
                />
                {fld.description && (
                  <p className="mt-1 text-[11px] text-text-muted">{fld.description}</p>
                )}
              </div>
            );
          })}

          {/* Navigasi Antar Section (Jika Multi-Halaman & Belum di Halaman Terakhir) */}
          {!isLastSection && (
            <div className="flex items-center justify-between pt-3 border-t border-border-subtle">
              {currentSectionIdx > 0 ? (
                <Button type="button" variant="secondary" onClick={handlePrevSection}>
                  <Icon name="ArrowLeft" size={14} />
                  <span>Sebelumnya</span>
                </Button>
              ) : (
                <span />
              )}
              <Button type="button" onClick={handleNextSection}>
                <span>Berikutnya</span>
                <Icon name="ArrowRight" size={14} />
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Kartu Pembayaran & Pengiriman (Tampil pada Halaman Terakhir) */}
      {isLastSection && isStandardForm && (
        <Card
          title="Konfirmasi Pengiriman"
          subtitle="Periksa kembali jawaban Anda sebelum mengirim formulir"
        >
          <div className="space-y-4">
            {errorMsg && (
              <p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs font-medium text-danger">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {sections.length > 1 && currentSectionIdx > 0 && (
                <Button type="button" variant="secondary" size="lg" onClick={handlePrevSection}>
                  <Icon name="ArrowLeft" size={15} />
                  <span>Sebelumnya</span>
                </Button>
              )}
              <Button type="submit" size="lg" className="flex-1" loading={submitting}>
                <Icon name="CheckCircle2" size={16} />
                <span>Kirim Formulir</span>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {isLastSection && !isStandardForm && (
        <Card
          title="Rincian Pembayaran & Konfirmasi"
          subtitle="Pilih metode pembayaran resmi yang tersedia di bawah ini"
        >
          <div className="space-y-4">
            <div
              className={`grid grid-cols-1 gap-4 ${
                enableQty ? 'sm:grid-cols-2' : 'sm:grid-cols-1'
              }`}
            >
              <Select
                label="Metode Pembayaran"
                value={selectedMethod?.id || ''}
                options={(form?.paymentOptions || []).map((m) => ({
                  value: m.id,
                  label: m.name,
                }))}
                onChange={(e) => setSelectedMethodId(e.target.value)}
              />

              {enableQty && (
                <Input
                  label={`Jumlah / Kuantitas (Maks. ${form.max_qty})`}
                  type="number"
                  min={1}
                  max={form.max_qty || 10}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              )}
            </div>

            {/* Rincian Dinamis Berdasarkan Tipe Metode Pembayaran */}
            {selectedMethod && (
              <div className="rounded-lg border border-border-strong bg-surface-muted p-4 space-y-3">
                {(selectedMethod.method_type === 'bank_transfer' ||
                  selectedMethod.method_type === 'ewallet') &&
                  selectedMethod.account_number && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-text-muted">
                          {selectedMethod.method_type === 'bank_transfer'
                            ? `Nomor Rekening ${selectedMethod.name}`
                            : `Nomor Akun ${selectedMethod.name}`}
                        </p>
                        <p className="mt-0.5 font-mono text-base font-bold text-text-primary">
                          {selectedMethod.account_number}
                        </p>
                        {selectedMethod.account_holder && (
                          <p className="text-xs text-text-secondary">
                            a.n. <strong>{selectedMethod.account_holder}</strong>
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleCopyAccountNumber}
                      >
                        <Icon name={copiedAccount ? 'Check' : 'Copy'} size={13} />
                        <span>{copiedAccount ? 'Tersalin!' : 'Salin Nomor'}</span>
                      </Button>
                    </div>
                  )}

                {selectedMethod.method_type === 'qris' && (
                  <div className="flex flex-col items-center gap-3 text-center">
                    <p className="text-xs font-semibold text-text-primary">
                      Pindai atau Unduh Kode QRIS — {selectedMethod.name}
                      {selectedMethod.account_holder ? ` (${selectedMethod.account_holder})` : ''}
                    </p>
                    {selectedMethod.qris_signed_url ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selectedMethod.qris_signed_url}
                          alt={`QRIS ${selectedMethod.name}`}
                          className="max-h-64 w-auto rounded-lg border border-border-subtle bg-surface p-2 object-contain"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={downloadingQris}
                          onClick={handleDownloadQris}
                        >
                          <Icon name="Download" size={13} />
                          <span>Download Gambar QRIS</span>
                        </Button>
                      </>
                    ) : (
                      <p className="text-xs text-text-muted">
                        Silakan hubungi panitia untuk kode QRIS pembayaran.
                      </p>
                    )}
                  </div>
                )}

                {selectedMethod.method_type === 'cash' && (
                  <div className="flex items-center gap-2.5 text-xs text-text-secondary">
                    <Icon name="Banknote" size={16} className="text-text-primary shrink-0" />
                    <span>
                      Pembayaran <strong>Tunai / Cash</strong> dilakukan langsung kepada petugas resmi tanpa transfer rekening atau QRIS.
                    </span>
                  </div>
                )}

                {selectedMethod.instructions && (
                  <p className="border-t border-border-subtle pt-2 text-[11px] text-text-muted">
                    {selectedMethod.instructions}
                  </p>
                )}
              </div>
            )}

            {/* Ringkasan Harga & Potongan Diskon */}
            <div className="rounded-lg border border-border-strong bg-surface-muted px-4 py-3 space-y-1.5 text-xs">
              {pricing.hasDiscount && (
                <>
                  <div className="flex items-center justify-between text-text-muted">
                    <span>Subtotal Harga Normal</span>
                    <span className="font-mono line-through">
                      {formatCurrencyIDR(pricing.grossAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-text-secondary">
                    <span>
                      Potongan Diskon{' '}
                      {form?.discount_type === 'percentage'
                        ? `(${Number(form.discount_value)}%)`
                        : ''}
                    </span>
                    <span className="font-mono font-semibold text-accent">
                      − {formatCurrencyIDR(pricing.discountAmount)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between pt-1 text-sm">
                <span className="font-semibold text-text-primary">Total Pembayaran</span>
                <strong className="font-mono text-base text-text-primary">
                  {formatCurrencyIDR(pricing.netAmount)}
                </strong>
              </div>
            </div>

            {requireProof && <PaymentProofUploader onImageReady={setProofBase64} />}

            {errorMsg && (
              <p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs font-medium text-danger">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {sections.length > 1 && currentSectionIdx > 0 && (
                <Button type="button" variant="secondary" size="lg" onClick={handlePrevSection}>
                  <Icon name="ArrowLeft" size={15} />
                  <span>Sebelumnya</span>
                </Button>
              )}
              <Button type="submit" size="lg" className="flex-1" loading={submitting}>
                <Icon name="CheckCircle2" size={16} />
                <span>
                  {requireProof
                    ? 'Kirim Formulir & Bukti Pembayaran'
                    : 'Kirim Pendaftaran Formulir'}
                </span>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {!isLastSection && errorMsg && (
        <p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs font-medium text-danger">
          {errorMsg}
        </p>
      )}
    </form>
  );
}

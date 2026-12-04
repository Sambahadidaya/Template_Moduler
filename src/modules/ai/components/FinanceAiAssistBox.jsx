'use client';

import { useState } from 'react';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { formatCurrencyIDR } from '@/lib/currency';
import { parseFinanceTransactionWithAiAction } from '../actions/ai-finance-helper.action';

/**
 * Widget AI Helper untuk disematkan pada TransactionFormModal (Finance).
 * Alur Human-in-the-Loop:
 * 1. Admin mengetik kalimat natural ("uang masuk 600rb dari pendaftaran atas nama fadli").
 * 2. AI menganalisis & mengkategorikan (arah kas, nominal, COA kas, COA lawan, nama, keperluan).
 * 3. Tampil panel konfirmasi hasil analisis AI.
 * 4. Admin klik "Terapkan ke Form" -> field form terisi dan tetap dapat diedit sebelum disimpan.
 */
export function FinanceAiAssistBox({
  coaAccounts = [],
  defaultOpen = false,
  onApplyDraft,
}) {
  const [expanded, setExpanded] = useState(Boolean(defaultOpen));
  const [promptText, setPromptText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [draftResult, setDraftResult] = useState(null);

  const findCoaLabel = (coaId) => {
    const found = coaAccounts.find((c) => c.id === coaId);
    return found ? `${found.code} — ${found.name}` : 'Default';
  };

  const handleAnalyze = async () => {
    const clean = promptText.trim();
    if (!clean || analyzing) return;
    setAnalyzing(true);
    setErrorMsg('');
    setDraftResult(null);

    try {
      const res = await parseFinanceTransactionWithAiAction({ text: clean });
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Gagal menganalisis teks dengan AI.');
        return;
      }
      setDraftResult(res);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmApply = () => {
    if (!draftResult?.draft) return;
    onApplyDraft?.(draftResult.draft);
    setDraftResult(null);
    setPromptText('');
  };

  return (
    <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-accent/15 p-1 text-accent">
            <Icon name="Bot" size={14} />
          </div>
          <div>
            <p className="text-xs font-semibold text-text-primary">
              Bantuan Input Cepat AI (Konfirmasi Wajib)
            </p>
            <p className="text-[11px] text-text-muted">
              Tulis kalimat natural, AI kategorikan ke form — tetap bisa diedit sebelum simpan
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setExpanded((v) => !v)}
        >
          <Icon name={expanded ? 'ChevronUp' : 'ChevronDown'} size={13} />
          <span>{expanded ? 'Tutup' : 'Buka AI'}</span>
        </Button>
      </div>

      {expanded && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAnalyze();
                }
              }}
              placeholder='Contoh: "uang masuk 600rb dari pendaftaran atas nama fadli"'
              className="flex-1 rounded-md border border-border-strong bg-surface-elevated px-3 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
              disabled={analyzing}
            />
            <Button
              type="button"
              size="sm"
              loading={analyzing}
              disabled={!promptText.trim() || analyzing}
              onClick={handleAnalyze}
            >
              <Icon name="Zap" size={13} />
              <span>Analisis AI</span>
            </Button>
          </div>

          {errorMsg && <p className="text-[11px] font-medium text-danger">{errorMsg}</p>}

          {draftResult?.draft && (
            <div className="rounded-md border border-border-strong bg-surface-elevated p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-text-primary">
                  Konfirmasi Hasil Kategorisasi AI
                </span>
                <Badge variant={draftResult.draft.direction === 'in' ? 'success' : 'warning'}>
                  {draftResult.draft.direction === 'in'
                    ? 'Pemasukan (Cash In)'
                    : 'Pengeluaran (Cash Out)'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-[11px] text-text-secondary">
                <div>
                  Nominal:{' '}
                  <strong className="font-mono text-text-primary">
                    {formatCurrencyIDR(
                      Number(draftResult.draft.unit_amount || 0) *
                        Number(draftResult.draft.qty || 1)
                    )}
                  </strong>{' '}
                  (Qty {draftResult.draft.qty})
                </div>
                <div>
                  Pihak:{' '}
                  <strong className="text-text-primary">
                    {draftResult.draft.payer_or_payee || '-'}
                  </strong>
                </div>
                <div>
                  Keperluan:{' '}
                  <strong className="text-text-primary">
                    {draftResult.draft.reference_title || '-'}
                  </strong>
                </div>
                <div>
                  Kas/Bank:{' '}
                  <strong className="text-text-primary">
                    {findCoaLabel(draftResult.draft.payment_coa_id)}
                  </strong>
                </div>
                <div className="sm:col-span-2">
                  Akun Lawan:{' '}
                  <strong className="text-text-primary">
                    {findCoaLabel(draftResult.draft.counterpart_coa_id)}
                  </strong>
                </div>
              </div>

              {draftResult.draft.confidence_note && (
                <p className="text-[11px] italic text-text-muted">
                  Catatan AI: {draftResult.draft.confidence_note}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setDraftResult(null)}
                >
                  Abaikan
                </Button>
                <Button type="button" size="sm" onClick={handleConfirmApply}>
                  <Icon name="Check" size={13} />
                  <span>Terapkan ke Form (Bisa Diedit)</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

'use client';

import { useMemo } from 'react';
import { Card } from '@ui/Card';
import { Badge } from '@ui/Badge';
import { Chart } from '@ui/Chart';
import { addAmounts, formatCurrencyIDR } from '@/lib/currency';

export function FormAnalyticsDashboard({ form, responses = [] }) {
  const isStandardForm = form?.form_type === 'standard';
  const kpi = useMemo(() => {
    const validRows = responses.filter((r) => r.status === 'valid');
    const pendingRows = responses.filter((r) => r.status === 'pending');
    const totalNet = addAmounts(...validRows.map((r) => r.amount || 0));
    const totalDiscount = addAmounts(...responses.map((r) => r.discount_amount || 0));

    return {
      totalCount: responses.length,
      validCount: validRows.length,
      pendingCount: pendingRows.length,
      totalNet,
      totalDiscount,
    };
  }, [responses]);

  const questionAnalytics = useMemo(() => {
    const activeFields = (form?.fields || []).filter((f) => f.field_type !== 'section');

    return activeFields.map((fld) => {
      const cfg = fld.config || {};
      const key = fld.field_key;
      const rawAnswers = responses
        .map((r) => r.answers_json?.[key])
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== '');

      if (fld.field_type === 'radio' || fld.field_type === 'select') {
        const counts = new Map();
        for (const opt of fld.options || []) {
          counts.set(opt, 0);
        }
        for (const ans of rawAnswers) {
          const k = String(ans);
          counts.set(k, (counts.get(k) || 0) + 1);
        }
        const labels = Array.from(counts.keys());
        const data = Array.from(counts.values());
        return {
          field: fld,
          answeredCount: rawAnswers.length,
          kind: 'single_choice',
          labels,
          data,
        };
      }

      if (fld.field_type === 'checkbox') {
        const counts = new Map();
        for (const opt of fld.options || []) {
          counts.set(opt, 0);
        }
        let respondentWithAny = 0;
        for (const ans of rawAnswers) {
          const list = Array.isArray(ans) ? ans : [ans];
          if (list.length > 0) respondentWithAny += 1;
          for (const item of list) {
            const k = String(item);
            if (k) counts.set(k, (counts.get(k) || 0) + 1);
          }
        }
        return {
          field: fld,
          answeredCount: respondentWithAny,
          kind: 'multi_choice',
          labels: Array.from(counts.keys()),
          data: Array.from(counts.values()),
        };
      }

      if (fld.field_type === 'linear_scale') {
        const minS = Number(cfg.min_scale ?? 1);
        const maxS = Number(cfg.max_scale ?? 5);
        const counts = new Map();
        for (let n = minS; n <= maxS; n += 1) {
          counts.set(String(n), 0);
        }
        let sumScore = 0;
        let validNums = 0;
        for (const ans of rawAnswers) {
          const num = Number(ans);
          if (Number.isFinite(num)) {
            sumScore += num;
            validNums += 1;
            const k = String(num);
            counts.set(k, (counts.get(k) || 0) + 1);
          }
        }
        const mean = validNums > 0 ? (sumScore / validNums).toFixed(2) : '0.00';
        return {
          field: fld,
          answeredCount: validNums,
          kind: 'linear_scale',
          mean,
          minLabel: cfg.min_label || '',
          maxLabel: cfg.max_label || '',
          labels: Array.from(counts.keys()),
          data: Array.from(counts.values()),
        };
      }

      if (fld.field_type === 'number') {
        const nums = rawAnswers.map((v) => Number(v)).filter((n) => Number.isFinite(n));
        const sum = nums.reduce((a, b) => a + b, 0);
        const min = nums.length > 0 ? Math.min(...nums) : 0;
        const max = nums.length > 0 ? Math.max(...nums) : 0;
        const avg = nums.length > 0 ? (sum / nums.length).toFixed(2) : '0';
        return {
          field: fld,
          answeredCount: nums.length,
          kind: 'number_stats',
          min,
          max,
          avg,
          sum,
        };
      }

      if (fld.field_type === 'members') {
        let totalMembers = 0;
        let teamsCount = 0;
        for (const ans of rawAnswers) {
          if (Array.isArray(ans)) {
            teamsCount += 1;
            totalMembers += ans.length;
          }
        }
        const avgPerTeam = teamsCount > 0 ? (totalMembers / teamsCount).toFixed(1) : '0.0';
        return {
          field: fld,
          answeredCount: teamsCount,
          kind: 'members_stats',
          totalMembers,
          avgPerTeam,
        };
      }

      // Default: text, textarea, email, date
      const recentList = rawAnswers
        .slice(0, 12)
        .map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v)));

      return {
        field: fld,
        answeredCount: rawAnswers.length,
        kind: 'text_list',
        recentList,
      };
    });
  }, [form?.fields, responses]);

  return (
    <div className="space-y-5">
      {/* KPI Ringkasan Formulir */}
      {isStandardForm ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card>
            <p className="text-xs text-text-muted">Total Responden</p>
            <p className="mt-1 font-mono text-xl font-bold text-text-primary">
              {kpi.totalCount}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Seluruh jawaban masuk</p>
          </Card>

          <Card>
            <p className="text-xs text-text-muted">Jenis Formulir</p>
            <p className="mt-1 text-base font-bold text-text-primary">
              Formulir Biasa (Tanpa Pembayaran)
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              {questionAnalytics.length} pertanyaan aktif dianalisis
            </p>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs text-text-muted">Total Responden</p>
            <p className="mt-1 font-mono text-xl font-bold text-text-primary">
              {kpi.totalCount}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Seluruh pengiriman masuk</p>
          </Card>

          <Card>
            <p className="text-xs text-text-muted">Status Verifikasi</p>
            <p className="mt-1 font-mono text-xl font-bold text-text-primary">
              {kpi.validCount} Valid
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              {kpi.pendingCount} menunggu verifikasi
            </p>
          </Card>

          <Card>
            <p className="text-xs text-text-muted">Penerimaan Terverifikasi</p>
            <p className="mt-1 font-mono text-xl font-bold text-text-primary">
              {formatCurrencyIDR(kpi.totalNet)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Nominal bersih (Valid)</p>
          </Card>

          <Card>
            <p className="text-xs text-text-muted">Total Potongan Diskon</p>
            <p className="mt-1 font-mono text-xl font-bold text-text-primary">
              {formatCurrencyIDR(kpi.totalDiscount)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Akumulasi diskon responden</p>
          </Card>
        </div>
      )}

      {/* Analitik per Pertanyaan */}
      {questionAnalytics.length === 0 ? (
        <Card title="Analitik Pertanyaan">
          <p className="text-xs text-text-muted">
            Formulir ini belum memiliki komponen pertanyaan untuk dianalisis.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {questionAnalytics.map((item) => (
            <Card
              key={item.field.field_key}
              title={item.field.label}
              subtitle={`${item.answeredCount} jawaban responden · Tipe: ${item.field.field_type}`}
            >
              {item.kind === 'single_choice' && (
                <div className="space-y-3">
                  <Chart
                    type="doughnut"
                    height={210}
                    labels={item.labels}
                    series={[{ label: 'Jumlah', data: item.data }]}
                  />
                  <div className="space-y-1 border-t border-border-subtle pt-2.5 text-xs">
                    {item.labels.map((lbl, idx) => {
                      const cnt = item.data[idx] || 0;
                      const pct =
                        item.answeredCount > 0
                          ? Math.round((cnt / item.answeredCount) * 100)
                          : 0;
                      return (
                        <div key={lbl} className="flex items-center justify-between">
                          <span className="text-text-secondary truncate pr-2">{lbl}</span>
                          <span className="font-mono font-medium text-text-primary">
                            {cnt} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {item.kind === 'multi_choice' && (
                <div className="space-y-3">
                  <Chart
                    type="bar"
                    height={210}
                    labels={item.labels}
                    series={[{ label: 'Pemilih', data: item.data }]}
                  />
                  <div className="space-y-1 border-t border-border-subtle pt-2.5 text-xs">
                    {item.labels.map((lbl, idx) => {
                      const cnt = item.data[idx] || 0;
                      const pct =
                        item.answeredCount > 0
                          ? Math.round((cnt / item.answeredCount) * 100)
                          : 0;
                      return (
                        <div key={lbl} className="flex items-center justify-between">
                          <span className="text-text-secondary truncate pr-2">{lbl}</span>
                          <span className="font-mono font-medium text-text-primary">
                            {cnt} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {item.kind === 'linear_scale' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-md border border-border-subtle bg-surface-muted px-3 py-2 text-xs">
                    <span className="text-text-secondary">Rata-rata Skor (Mean)</span>
                    <Badge variant="primary">Skor {item.mean}</Badge>
                  </div>
                  <Chart
                    type="bar"
                    height={190}
                    labels={item.labels}
                    series={[{ label: 'Distribusi Skor', data: item.data }]}
                  />
                  {(item.minLabel || item.maxLabel) && (
                    <div className="flex justify-between text-[11px] text-text-muted">
                      <span>Min: {item.minLabel || '-'}</span>
                      <span>Maks: {item.maxLabel || '-'}</span>
                    </div>
                  )}
                </div>
              )}

              {item.kind === 'number_stats' && (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
                    <p className="text-text-muted">Rata-rata</p>
                    <p className="mt-0.5 font-mono text-base font-bold text-text-primary">
                      {item.avg}
                    </p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
                    <p className="text-text-muted">Total Akumulasi</p>
                    <p className="mt-0.5 font-mono text-base font-bold text-text-primary">
                      {item.sum}
                    </p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
                    <p className="text-text-muted">Nilai Minimum</p>
                    <p className="mt-0.5 font-mono font-semibold text-text-primary">{item.min}</p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
                    <p className="text-text-muted">Nilai Maksimum</p>
                    <p className="mt-0.5 font-mono font-semibold text-text-primary">{item.max}</p>
                  </div>
                </div>
              )}

              {item.kind === 'members_stats' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
                    <p className="text-text-muted">Total Seluruh Anggota</p>
                    <p className="mt-1 font-mono text-lg font-bold text-text-primary">
                      {item.totalMembers} Orang
                    </p>
                  </div>
                  <div className="rounded-md border border-border-subtle bg-surface-muted p-3">
                    <p className="text-text-muted">Rata-rata Anggota per Tim</p>
                    <p className="mt-1 font-mono text-lg font-bold text-text-primary">
                      {item.avgPerTeam} Orang
                    </p>
                  </div>
                </div>
              )}

              {item.kind === 'text_list' && (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {item.recentList.length === 0 ? (
                    <p className="text-text-muted italic">Belum ada jawaban teks.</p>
                  ) : (
                    item.recentList.map((txt, idx) => (
                      <div
                        key={idx}
                        className="rounded border border-border-subtle bg-surface-muted px-2.5 py-1.5 text-text-primary"
                      >
                        {txt}
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

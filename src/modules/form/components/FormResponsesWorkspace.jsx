'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { ResponsesTable } from './ResponsesTable';
import { FormAnalyticsDashboard } from './FormAnalyticsDashboard';

export function FormResponsesWorkspace({
  currentFormId = 'all',
  selectedForm = null,
  allForms = [],
  initialResponses = [],
}) {
  const router = useRouter();
  const isAllFormsView = currentFormId === 'all' || !selectedForm;
  const isSelectedStandard = !isAllFormsView && selectedForm?.form_type === 'standard';

  const [responses, setResponses] = useState(initialResponses);
  const [activeTab, setActiveTab] = useState('table'); // 'table' | 'analytics'
  const [filterFormId, setFilterFormId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchKeyword, setSearchKeyword] = useState('');

  const filteredResponses = useMemo(() => {
    return responses.filter((r) => {
      if (isAllFormsView && filterFormId !== 'all' && r.form_id !== filterFormId) {
        return false;
      }
      if (filterStatus !== 'all' && r.status !== filterStatus) {
        return false;
      }
      if (searchKeyword.trim()) {
        const q = searchKeyword.trim().toLowerCase();
        const hay = `${r.submission_number || ''} ${r.respondent_name || ''} ${r.respondent_email || ''} ${r.form_title || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterFormId, filterStatus, isAllFormsView, responses, searchKeyword]);

  const handleDeletedSubmission = (deletedId) => {
    setResponses((prev) => prev.filter((item) => item.id !== deletedId));
  };

  return (
    <div className="space-y-4">
      {/* Bar Filter & Navigasi Formulir Spesifik */}
      <Card>
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
          {isAllFormsView ? (
            <div className="md:col-span-4">
              <Select
                label="Filter Berdasarkan Formulir"
                value={filterFormId}
                options={[
                  { value: 'all', label: 'Semua Formulir Terdaftar' },
                  ...allForms.map((f) => ({
                    value: f.id,
                    label: `${f.title} (${Number(f.total_submissions ?? 0)} responden)`,
                  })),
                ]}
                onChange={(e) => setFilterFormId(e.target.value)}
              />
            </div>
          ) : (
            <div className="md:col-span-4">
              <Select
                label="Pindah ke Formulir Lain"
                value={selectedForm.id}
                options={[
                  { value: 'all', label: '← Tampilkan Semua Formulir (/all)' },
                  ...allForms.map((f) => ({
                    value: f.id,
                    label: f.title,
                  })),
                ]}
                onChange={(e) => router.push(`/form/responses/${e.target.value}`)}
              />
            </div>
          )}

          {!isSelectedStandard && (
            <div className="md:col-span-3">
              <Select
                label="Filter Status Pembayaran"
                value={filterStatus}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'valid', label: 'Valid (Terverifikasi)' },
                  { value: 'pending', label: 'Pending (Menunggu)' },
                  { value: 'rejected', label: 'Rejected (Ditolak)' },
                ]}
                onChange={(e) => setFilterStatus(e.target.value)}
              />
            </div>
          )}

          <div className={isSelectedStandard ? 'md:col-span-6' : 'md:col-span-3'}>
            <Input
              label="Cari Responden / No. Reg"
              placeholder="Ketik nama atau nomor..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
            />
          </div>

          <div className="md:col-span-2 flex justify-end">
            {isAllFormsView && filterFormId !== 'all' ? (
              <Link href={`/form/responses/${filterFormId}`} className="w-full">
                <Button size="md" className="w-full">
                  <Icon name="BarChart3" size={14} />
                  <span>Analitik Form</span>
                </Button>
              </Link>
            ) : !isAllFormsView ? (
              <Link href={`/form/builder/${selectedForm.id}`} className="w-full">
                <Button variant="secondary" size="md" className="w-full">
                  <Icon name="Pencil" size={14} />
                  <span>Edit Form</span>
                </Button>
              </Link>
            ) : (
              <Link href="/form" className="w-full">
                <Button variant="secondary" size="md" className="w-full">
                  <Icon name="List" size={14} />
                  <span>Daftar Form</span>
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Pilihan 2 Mode Tampilan pada Halaman Responden Formulir Spesifik */}
        {!isAllFormsView && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'table' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('table')}
            >
              <Icon name="Table" size={14} />
              <span>Daftar Responden (Tabel)</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant={activeTab === 'analytics' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('analytics')}
            >
              <Icon name="PieChart" size={14} />
              <span>Rekap & Grafik Analitik Pertanyaan</span>
            </Button>
          </div>
        )}
      </Card>

      {/* Konten Utama: Tabel Responden atau Dashboard Analitik Pertanyaan */}
      {!isAllFormsView && activeTab === 'analytics' ? (
        <FormAnalyticsDashboard form={selectedForm} responses={filteredResponses} />
      ) : (
        <ResponsesTable
          initialResponses={filteredResponses}
          formFields={selectedForm?.fields || []}
          showFormColumnLink={isAllFormsView}
          isStandardForm={isSelectedStandard}
          onDeletedSubmission={handleDeletedSubmission}
        />
      )}
    </div>
  );
}

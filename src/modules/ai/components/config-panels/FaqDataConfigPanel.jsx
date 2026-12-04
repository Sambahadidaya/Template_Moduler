'use client';

import { useState } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import {
  deleteAiFaqEntryAction,
  saveAiFaqEntryAction,
} from '../../actions/ai-faq.action';

const EMPTY_FORM = {
  id: '',
  title: '',
  category: 'umum',
  data_type: 'faq',
  question_keywords: '',
  content: '',
  priority: '10',
  is_active: true,
};

export function FaqDataConfigPanel({ faqs = [], onFaqsChange, onNotify }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...(form.id ? { id: form.id } : {}),
        title: form.title,
        category: form.category,
        data_type: form.data_type,
        question_keywords: form.question_keywords,
        content: form.content,
        priority: Number(form.priority || 10),
        is_active: form.is_active,
      };
      const res = await saveAiFaqEntryAction(payload);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menyimpan FAQ/Data', res?.error || 'Error.');
        return;
      }

      if (form.id) {
        onFaqsChange?.(faqs.map((f) => (f.id === res.entry.id ? res.entry : f)));
      } else {
        onFaqsChange?.([res.entry, ...faqs]);
      }
      setForm(EMPTY_FORM);
      onNotify?.('success', 'Data Pengetahuan Tersimpan', `"${res.entry.title}" siap digunakan oleh AI.`);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (entry) => {
    setForm({
      id: entry.id,
      title: entry.title || '',
      category: entry.category || 'umum',
      data_type: entry.data_type || 'faq',
      question_keywords: entry.question_keywords || '',
      content: entry.content || '',
      priority: String(entry.priority ?? 10),
      is_active: Boolean(entry.is_active),
    });
  };

  const handleDelete = async (entry) => {
    setBusyId(entry.id);
    try {
      const res = await deleteAiFaqEntryAction(entry.id);
      if (!res?.ok) {
        onNotify?.('error', 'Gagal Menghapus', res?.error || 'Error.');
        return;
      }
      onFaqsChange?.(faqs.filter((f) => f.id !== entry.id));
      if (form.id === entry.id) setForm(EMPTY_FORM);
      onNotify?.('success', 'Entri Dihapus', `"${entry.title}" dihapus dari basis pengetahuan.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title={form.id ? 'Edit Entri FAQ / Data Mentah' : 'Tambah FAQ / Data Mentah Internal'}
        subtitle="Gunakan untuk SOP, daftar harga, kontak penting, atau data mentah teks/JSON agar AI menjawab akurat tanpa halusinasi."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Judul Entri"
              required
              placeholder="Contoh: SOP Verifikasi Pembayaran"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            />
            <Input
              label="Kategori"
              required
              placeholder="umum / finance / sop / produk"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            />
            <Select
              label="Tipe Data"
              value={form.data_type}
              options={[
                { value: 'faq', label: 'FAQ (Tanya-Jawab)' },
                { value: 'raw_text', label: 'Data Mentah (Teks / Markdown)' },
                { value: 'structured_json', label: 'Data Terstruktur (JSON)' },
              ]}
              onChange={(e) => setForm((p) => ({ ...p, data_type: e.target.value }))}
            />
            <Input
              label="Prioritas (1 = Tertinggi)"
              type="number"
              min={1}
              max={100}
              value={form.priority}
              onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
            />
          </div>

          <Input
            label="Kata Kunci Pencocokan (pisahkan dengan koma)"
            placeholder="pembayaran, transfer, pendaftaran, rekening, refund"
            value={form.question_keywords}
            onChange={(e) => setForm((p) => ({ ...p, question_keywords: e.target.value }))}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-primary">
              Konten / Jawaban / Data Mentah
            </label>
            <textarea
              rows={5}
              required
              placeholder="Tulis isi FAQ, SOP, atau tempel data mentah JSON/teks di sini..."
              value={form.content}
              onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
              className="w-full rounded-md border border-border-strong bg-surface-elevated px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                className="h-4 w-4 accent-accent"
              />
              <span>Aktifkan entri ini untuk pencarian AI</span>
            </label>

            <div className="flex items-center gap-2">
              {form.id && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setForm(EMPTY_FORM)}
                >
                  Batal Edit
                </Button>
              )}
              <Button type="submit" size="sm" loading={saving}>
                <Icon name="Save" size={14} />
                <span>{form.id ? 'Perbarui Entri' : 'Tambah ke Basis Pengetahuan'}</span>
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Card
        title={`Daftar FAQ & Data Mentah (${faqs.length})`}
        subtitle="Entri aktif otomatis disuntikkan ke dalam blok terisolasi <faq_knowledge> bila cocok dengan pertanyaan."
      >
        {faqs.length === 0 ? (
          <p className="text-xs text-text-muted py-4 text-center">
            Belum ada entri FAQ atau data mentah.
          </p>
        ) : (
          <div className="space-y-2.5">
            {faqs.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3.5"
              >
                <div className="space-y-1 flex-1 min-w-[220px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">#{item.priority}</Badge>
                    <Badge variant="info">{item.data_type}</Badge>
                    <Badge variant="neutral">{item.category}</Badge>
                    <span className="text-xs font-semibold text-text-primary">{item.title}</span>
                    {!item.is_active && <Badge variant="warning">Nonaktif</Badge>}
                  </div>
                  <p className="text-xs text-text-muted line-clamp-2">{item.content}</p>
                  {item.question_keywords && (
                    <p className="text-[11px] text-text-secondary">
                      Kata kunci: {item.question_keywords}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="secondary" size="sm" onClick={() => handleEdit(item)}>
                    <Icon name="Pencil" size={13} />
                    <span>Edit</span>
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => handleDelete(item)}
                  >
                    <Icon name="Trash2" size={13} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

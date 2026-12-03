'use client';

import { Card } from '@ui/Card';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';

const FIELD_TYPES = [
  { type: 'text', label: 'Teks Singkat', icon: 'FileText' },
  { type: 'textarea', label: 'Paragraf Panjang', icon: 'ClipboardList' },
  { type: 'number', label: 'Angka / Nomor', icon: 'Hash' },
  { type: 'email', label: 'Alamat Email', icon: 'Mail' },
  { type: 'select', label: 'Pilihan Dropdown', icon: 'ChevronDown' },
  { type: 'members', label: 'Daftar Anggota (Sub-Input)', icon: 'Users' },
];

export function FieldPalette({ onSelectFieldType }) {
  return (
    <Card title="Komponen Pertanyaan" subtitle="Klik untuk menambahkan ke formulir">
      <div className="space-y-2">
        {FIELD_TYPES.map((item) => (
          <Button
            key={item.type}
            type="button"
            variant="secondary"
            size="sm"
            className="w-full justify-start"
            onClick={() => onSelectFieldType(item.type)}
          >
            <Icon name={item.icon} size={15} />
            <span>{item.label}</span>
          </Button>
        ))}
      </div>
    </Card>
  );
}

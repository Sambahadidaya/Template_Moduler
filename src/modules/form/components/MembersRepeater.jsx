'use client';

import { useEffect } from 'react';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';

function createEmptyMemberRow(subFields = []) {
  const row = {};
  for (const sf of subFields) {
    row[sf.key] = sf.type === 'select' ? sf.options?.[0] || '' : '';
  }
  return row;
}

/**
 * Komponen Sub-Input Anggota Dinamis (Repeater) pada Halaman Formulir Publik:
 * - Mendukung batas maksimal anggota (tombol Tambah Anggota nonaktif saat penuh)
 * - Mendukung hapus per baris anggota
 * - Mendukung tombol Format / Reset seluruh isian anggota
 */
export function MembersRepeater({
  field,
  value = [],
  onChange,
}) {
  const cfg = field?.config || field?.config_json || {};
  const minMembers = field?.is_required
    ? Math.max(1, Number(cfg.min_members ?? 1))
    : Math.max(0, Number(cfg.min_members ?? 0));
  const maxMembers = Math.max(1, Number(cfg.max_members ?? 5));
  const subFields = Array.isArray(cfg.sub_fields) ? cfg.sub_fields : [];

  const members = Array.isArray(value) ? value : [];
  const isAtMaxLimit = members.length >= maxMembers;

  // Inisialisasi baris awal sesuai minMembers
  useEffect(() => {
    if (members.length < minMembers && subFields.length > 0) {
      const needed = minMembers - members.length;
      const initial = [...members];
      for (let i = 0; i < needed; i += 1) {
        initial.push(createEmptyMemberRow(subFields));
      }
      onChange(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minMembers, subFields.length]);

  const handleAddMember = () => {
    if (isAtMaxLimit) return;
    onChange([...members, createEmptyMemberRow(subFields)]);
  };

  const handleRemoveMember = (index) => {
    if (members.length <= minMembers) return;
    onChange(members.filter((_, idx) => idx !== index));
  };

  const handleFormatMembers = () => {
    const count = Math.max(minMembers, 1);
    const formatted = [];
    for (let i = 0; i < count; i += 1) {
      formatted.push(createEmptyMemberRow(subFields));
    }
    onChange(formatted);
  };

  const handleUpdateCell = (rowIndex, subKey, newVal) => {
    onChange(
      members.map((item, idx) =>
        idx === rowIndex ? { ...item, [subKey]: newVal } : item
      )
    );
  };

  return (
    <div className="rounded-lg border border-border-strong bg-surface-muted p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-text-primary">
            {field.label}
            {field.is_required && <span className="ml-1 text-danger">*</span>}
          </p>
          <p className="text-[11px] text-text-muted">
            {field.placeholder || `Minimal ${minMembers} anggota · Maksimal ${maxMembers} anggota`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={isAtMaxLimit ? 'danger' : 'primary'}>
            {members.length} / {maxMembers} Anggota
          </Badge>
          {members.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleFormatMembers}
            >
              <Icon name="RotateCcw" size={13} />
              <span>Format Anggota</span>
            </Button>
          )}
        </div>
      </div>

      {members.length === 0 ? (
        <p className="text-xs text-text-muted">
          Belum ada anggota ditambahkan. Klik tombol Tambah Anggota di bawah.
        </p>
      ) : (
        <div className="space-y-2.5">
          {members.map((memberRow, rowIdx) => (
            <div
              key={rowIdx}
              className="rounded-md border border-border-subtle bg-surface p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-1.5">
                <span className="text-xs font-semibold text-text-primary">
                  Anggota #{rowIdx + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={members.length <= minMembers}
                  onClick={() => handleRemoveMember(rowIdx)}
                >
                  <Icon name="Trash2" size={13} className="text-danger" />
                  <span className="text-danger">Hapus</span>
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {subFields.map((sf) => {
                  if (sf.type === 'select') {
                    return (
                      <Select
                        key={sf.key}
                        label={sf.label}
                        required={sf.is_required}
                        value={memberRow[sf.key] || sf.options?.[0] || ''}
                        options={(sf.options || []).map((opt) => ({
                          value: opt,
                          label: opt,
                        }))}
                        onChange={(e) => handleUpdateCell(rowIdx, sf.key, e.target.value)}
                      />
                    );
                  }

                  return (
                    <Input
                      key={sf.key}
                      label={sf.label}
                      type={
                        sf.type === 'number'
                          ? 'number'
                          : sf.type === 'email'
                            ? 'email'
                            : 'text'
                      }
                      required={sf.is_required}
                      value={memberRow[sf.key] || ''}
                      onChange={(e) => handleUpdateCell(rowIdx, sf.key, e.target.value)}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isAtMaxLimit}
          onClick={handleAddMember}
        >
          <Icon name="UserPlus" size={14} />
          <span>
            {isAtMaxLimit
              ? `Batas Maksimal Tercapai (${maxMembers} Anggota)`
              : 'Tambah Anggota'}
          </span>
        </Button>

        {isAtMaxLimit && (
          <span className="text-[11px] font-medium text-text-muted">
            Kuota anggota pada formulir ini dibatasi maksimal {maxMembers} orang.
          </span>
        )}
      </div>
    </div>
  );
}

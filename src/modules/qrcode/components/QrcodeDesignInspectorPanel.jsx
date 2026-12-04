'use client';

import { useRef } from 'react';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { themeTokens } from '@core/theme/theme';
import {
  QR_DYNAMIC_TOKENS,
  QR_FONT_OPTIONS,
} from '../services/qr-renderer.service';

const DOT_STYLE_OPTIONS = [
  { value: 'square', label: 'Kotak (Klasik)' },
  { value: 'dots', label: 'Titik / Bulat (Dots)' },
  { value: 'rounded', label: 'Kotak Membulat (Rounded)' },
  { value: 'star', label: 'Bintang-Bintang (Star)' },
  { value: 'diamond', label: 'Belah Ketupat (Diamond)' },
  { value: 'classy', label: 'Classy / Halus' },
];

const EYE_STYLE_OPTIONS = [
  { value: 'square', label: 'Kotak Tajam' },
  { value: 'rounded', label: 'Membulat (Rounded)' },
  { value: 'circle', label: 'Lingkaran (Circle)' },
];

const ECC_OPTIONS = [
  { value: 'L', label: 'L — 7% (Renggang, paling ringan)' },
  { value: 'M', label: 'M — 15% (Standar seimbang)' },
  { value: 'Q', label: 'Q — 25% (Padat, tahan gores)' },
  { value: 'H', label: 'H — 30% (Sangat Padat, ideal untuk Logo)' },
];

const FRAME_SHAPE_OPTIONS = [
  { value: 'square', label: 'Kotak (Square)' },
  { value: 'circle', label: 'Bulat (Circle)' },
  { value: 'custom', label: 'Custom Radius Border' },
];

const LOGO_SHAPE_OPTIONS = [
  { value: 'square', label: 'Kotak' },
  { value: 'rounded', label: 'Membulat (Rounded)' },
  { value: 'circle', label: 'Lingkaran' },
  { value: 'custom', label: 'Custom Radius Border' },
];

function getLogoPreviewBorderRadius(shape, customRadiusPx = 12) {
  if (shape === 'circle') return '9999px';
  if (shape === 'square') return '0px';
  if (shape === 'custom') return `${Math.max(0, Math.min(28, Math.round(Number(customRadiusPx || 0) * 0.55)))}px`;
  return '10px';
}

export function QrcodeDesignInspectorPanel({
  draft,
  onChange,
  onSelectLogoFile,
  onClearLogo,
}) {
  const logoInputRef = useRef(null);

  const handleInsertDynamicToken = (tokenKey) => {
    const token = `{{${tokenKey}}}`;
    const current = String(draft.dynamic_template || '');
    onChange({ dynamic_template: current ? `${current} ${token}` : token });
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (typeof onSelectLogoFile === 'function') {
      onSelectLogoFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* 1. Identitas Template */}
      <Card
        title="Identitas Template Gaya QR"
        subtitle="Template tersimpan dapat dipilih di Buat QR Code dan Desain Kwitansi/Invoice"
      >
        <div className="space-y-3">
          <Input
            label="Nama Template Gaya QR"
            placeholder="Contoh: Gaya Bintang + Logo Korporat"
            value={draft.name || ''}
            onChange={(e) => onChange({ name: e.target.value })}
          />
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
            <input
              type="checkbox"
              checked={Boolean(draft.is_default)}
              onChange={(e) => onChange({ is_default: e.target.checked })}
              className="accent-accent"
            />
            <span>Jadikan sebagai Template Default untuk pratinjau QR Code</span>
          </label>
        </div>
      </Card>

      {/* 2. Warna Code & Background */}
      <Card
        title="Warna Kode & Latar Belakang"
        subtitle="Pastikan kontras warna kode terhadap latar cukup tinggi agar mudah dipindai"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Warna Code QR
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.fg_color || themeTokens.light.textPrimary}
                  onChange={(e) => onChange({ fg_color: e.target.value })}
                  className="h-9 w-11 cursor-pointer rounded border border-border-strong bg-surface p-0.5"
                />
                <span className="font-mono text-[11px] uppercase text-text-muted">
                  {draft.fg_color}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Warna Mata QR
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.eye_color || draft.fg_color || themeTokens.light.textPrimary}
                  onChange={(e) => onChange({ eye_color: e.target.value })}
                  className="h-9 w-11 cursor-pointer rounded border border-border-strong bg-surface p-0.5"
                />
                {draft.eye_color ? (
                  <button
                    type="button"
                    onClick={() => onChange({ eye_color: null })}
                    className="text-[11px] text-text-muted underline hover:text-text-primary"
                  >
                    Ikut Code
                  </button>
                ) : (
                  <span className="text-[11px] text-text-muted">Ikut Code</span>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Warna Background
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={Boolean(draft.bg_transparent)}
                  value={draft.bg_color || themeTokens.light.surface}
                  onChange={(e) => onChange({ bg_color: e.target.value })}
                  className="h-9 w-11 cursor-pointer rounded border border-border-strong bg-surface p-0.5 disabled:opacity-40"
                />
                <span className="font-mono text-[11px] uppercase text-text-muted">
                  {draft.bg_transparent ? 'Transparan' : draft.bg_color}
                </span>
              </div>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
            <input
              type="checkbox"
              checked={Boolean(draft.bg_transparent)}
              onChange={(e) => onChange({ bg_transparent: e.target.checked })}
              className="accent-accent"
            />
            <span>Gunakan latar belakang transparan (optimal untuk unduh PNG / SVG)</span>
          </label>
        </div>
      </Card>

      {/* 3. Style Modul, Mata QR & Kepadatan */}
      <Card
        title="Style QR & Kepadatan Code"
        subtitle="Atur bentuk titik modul (kotak, titik, bintang, dll.), mata QR, dan tingkat koreksi error"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Style Modul QR"
              value={draft.dot_style || 'square'}
              options={DOT_STYLE_OPTIONS}
              onChange={(e) => onChange({ dot_style: e.target.value })}
            />
            <Select
              label="Style Mata / Finder QR"
              value={draft.eye_style || 'square'}
              options={EYE_STYLE_OPTIONS}
              onChange={(e) => onChange({ eye_style: e.target.value })}
            />
          </div>

          <Select
            label="Kepadatan Code (Error Correction Level)"
            value={draft.error_correction || 'M'}
            options={ECC_OPTIONS}
            onChange={(e) => onChange({ error_correction: e.target.value })}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-text-secondary">Margin Quiet Zone</span>
                <span className="font-mono text-text-muted">{draft.quiet_zone ?? 2} modul</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={draft.quiet_zone ?? 2}
                onChange={(e) => onChange({ quiet_zone: Number(e.target.value) })}
                className="w-full cursor-pointer accent-accent"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-text-secondary">Resolusi Render QR</span>
                <span className="font-mono text-text-muted">{draft.qr_size_px ?? 480} px</span>
              </div>
              <input
                type="range"
                min={240}
                max={960}
                step={40}
                value={draft.qr_size_px ?? 480}
                onChange={(e) => onChange({ qr_size_px: Number(e.target.value) })}
                className="w-full cursor-pointer accent-accent"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* 4. Bentuk Wadah / Hasil QR */}
      <Card
        title="Bentuk Hasil QR & Border Radius"
        subtitle="Pilih hasil kotak, bulat penuh, atau radius sudut kustom"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Bentuk Hasil QR"
              value={draft.frame_shape || 'square'}
              options={FRAME_SHAPE_OPTIONS}
              onChange={(e) => onChange({ frame_shape: e.target.value })}
            />

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-text-secondary">Padding Wadah</span>
                <span className="font-mono text-text-muted">{draft.frame_padding_px ?? 16} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={64}
                step={2}
                value={draft.frame_padding_px ?? 16}
                onChange={(e) => onChange({ frame_padding_px: Number(e.target.value) })}
                className="w-full cursor-pointer accent-accent"
              />
            </div>
          </div>

          {draft.frame_shape === 'custom' && (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-text-secondary">Custom Radius Border</span>
                <span className="font-mono text-text-muted">{draft.border_radius_px ?? 24} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={160}
                step={2}
                value={draft.border_radius_px ?? 24}
                onChange={(e) => onChange({ border_radius_px: Number(e.target.value) })}
                className="w-full cursor-pointer accent-accent"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-text-secondary">Ketebalan Garis Tepi</span>
                <span className="font-mono text-text-muted">{draft.frame_border_width ?? 0} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={draft.frame_border_width ?? 0}
                onChange={(e) => onChange({ frame_border_width: Number(e.target.value) })}
                className="w-full cursor-pointer accent-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Warna Garis Tepi
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={!draft.frame_border_width}
                  value={draft.frame_border_color || themeTokens.light.borderSubtle}
                  onChange={(e) => onChange({ frame_border_color: e.target.value })}
                  className="h-9 w-11 cursor-pointer rounded border border-border-strong bg-surface p-0.5 disabled:opacity-40"
                />
                <span className="font-mono text-[11px] uppercase text-text-muted">
                  {draft.frame_border_color}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* 5. Logo Tengah QR */}
      <Card
        title="Logo di Tengah QR Code"
        subtitle="Unggah dan potong (crop) logo agar proporsional; area tengah QR otomatis dikosongkan"
      >
        <div className="space-y-3.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-text-primary">
            <input
              type="checkbox"
              checked={Boolean(draft.use_logo)}
              onChange={(e) => onChange({ use_logo: e.target.checked })}
              className="accent-accent"
            />
            <span>Gunakan Logo di Tengah QR Code</span>
          </label>

          {draft.use_logo && (
            <div className="space-y-3 rounded-md border border-border-subtle bg-surface-muted p-3">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                {draft.logo_data_webp ? (
                  <div
                    className="flex h-14 w-14 items-center justify-center overflow-hidden border border-border-strong bg-surface-muted bg-[radial-gradient(var(--color-border-strong)_1px,transparent_1px)] [background-size:8px_8px] p-0.5"
                    style={{
                      borderRadius: getLogoPreviewBorderRadius(
                        draft.logo_shape,
                        draft.logo_border_radius_px
                      ),
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={draft.logo_data_webp}
                      alt="Pratinjau Logo QR"
                      className="h-full w-full object-contain"
                      style={{
                        borderRadius: getLogoPreviewBorderRadius(
                          draft.logo_shape,
                          draft.logo_border_radius_px
                        ),
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-md border border-dashed border-border-strong bg-surface text-text-muted">
                    <Icon name="Image" size={20} />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <Icon name="Upload" size={14} />
                    <span>{draft.logo_data_webp ? 'Ganti & Crop Logo' : 'Upload & Crop Logo'}</span>
                  </Button>
                  {draft.logo_data_webp && (
                    <Button type="button" variant="danger" size="sm" onClick={onClearLogo}>
                      <Icon name="Trash2" size={13} />
                      <span>Hapus Logo</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary">Ukuran Logo</span>
                    <span className="font-mono text-text-muted">{draft.logo_size_percent ?? 22}%</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={30}
                    step={1}
                    value={draft.logo_size_percent ?? 22}
                    onChange={(e) => onChange({ logo_size_percent: Number(e.target.value) })}
                    className="w-full cursor-pointer accent-accent"
                  />
                </div>

                <Select
                  label="Bentuk Frame Logo"
                  value={draft.logo_shape || 'rounded'}
                  options={LOGO_SHAPE_OPTIONS}
                  onChange={(e) => onChange({ logo_shape: e.target.value })}
                />
              </div>

              {draft.logo_shape === 'custom' && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary">Custom Radius Frame Logo</span>
                    <span className="font-mono text-text-muted">{draft.logo_border_radius_px ?? 12} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={draft.logo_border_radius_px ?? 12}
                    onChange={(e) => onChange({ logo_border_radius_px: Number(e.target.value) })}
                    className="w-full cursor-pointer accent-accent"
                  />
                </div>
              )}

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
                <input
                  type="checkbox"
                  checked={Boolean(draft.logo_bg_padding)}
                  onChange={(e) => onChange({ logo_bg_padding: e.target.checked })}
                  className="accent-accent"
                />
                <span>Tambahkan bingkai latar solid di belakang logo (matikan untuk logo PNG transparan murni)</span>
              </label>
            </div>
          )}
        </div>
      </Card>

      {/* 6. Teks Statis / Dinamis & Tipografi ala /finance/design-kwt-inv */}
      <Card
        title="Teks di Dalam QR (Statis & Dinamis)"
        subtitle="Tampilkan teks statis atau data dinamis dari tabel QR (Nama QR, No QR, Tanggal) dengan pengaturan tipografi lengkap"
      >
        <div className="space-y-3.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-text-primary">
            <input
              type="checkbox"
              checked={Boolean(draft.show_text)}
              onChange={(e) => onChange({ show_text: e.target.checked })}
              className="accent-accent"
            />
            <span>Tampilkan Teks di Dalam QR Code</span>
          </label>

          {draft.show_text && (
            <div className="space-y-3.5 rounded-md border border-border-subtle bg-surface-muted p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Sumber Teks"
                  value={draft.text_mode || 'dynamic'}
                  options={[
                    { value: 'dynamic', label: 'Teks Dinamis (Dari Tabel QR Code)' },
                    { value: 'static', label: 'Teks Statis (Ketik Manual)' },
                  ]}
                  onChange={(e) => onChange({ text_mode: e.target.value })}
                />

                <Select
                  label="Posisi Teks"
                  value={draft.text_position || 'bottom'}
                  options={[
                    { value: 'bottom', label: 'Di Bawah QR Code' },
                    { value: 'top', label: 'Di Atas QR Code' },
                  ]}
                  onChange={(e) => onChange({ text_position: e.target.value })}
                />
              </div>

              {draft.text_mode === 'static' ? (
                <Input
                  label="Isi Teks Statis"
                  placeholder="Contoh: Scan untuk Membuka Tautan"
                  value={draft.static_text || ''}
                  onChange={(e) => onChange({ static_text: e.target.value })}
                />
              ) : (
                <div className="space-y-2">
                  <Input
                    label="Template Teks Dinamis"
                    placeholder="{{qr_name}}"
                    value={draft.dynamic_template || ''}
                    onChange={(e) => onChange({ dynamic_template: e.target.value })}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-text-muted">Sisipkan field:</span>
                    {QR_DYNAMIC_TOKENS.map((tok) => (
                      <button
                        key={tok.key}
                        type="button"
                        onClick={() => handleInsertDynamicToken(tok.key)}
                        className="rounded border border-border-strong bg-surface px-2 py-0.5 font-mono text-[11px] text-text-primary transition-colors hover:border-accent hover:text-accent"
                      >
                        + {tok.label} ({`{{${tok.key}}}`})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tipografi ala /finance/design-kwt-inv */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Jenis Font"
                  value={draft.font_family || 'poppins'}
                  options={QR_FONT_OPTIONS.map((f) => ({ value: f.value, label: f.label }))}
                  onChange={(e) => onChange({ font_family: e.target.value })}
                />

                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Ukuran (px)"
                    type="number"
                    min={8}
                    max={48}
                    value={draft.font_size ?? 16}
                    onChange={(e) => onChange({ font_size: Number(e.target.value || 16) })}
                  />
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-secondary">
                      Warna Teks
                    </label>
                    <input
                      type="color"
                      value={draft.text_color || themeTokens.light.textPrimary}
                      onChange={(e) => onChange({ text_color: e.target.value })}
                      className="h-9 w-full cursor-pointer rounded border border-border-strong bg-surface p-0.5"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={draft.font_bold ? 'primary' : 'secondary'}
                    onClick={() => onChange({ font_bold: !draft.font_bold })}
                    aria-label="Tebal"
                  >
                    <Icon name="Bold" size={13} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={draft.font_italic ? 'primary' : 'secondary'}
                    onClick={() => onChange({ font_italic: !draft.font_italic })}
                    aria-label="Miring"
                  >
                    <Icon name="Italic" size={13} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={draft.font_underline ? 'primary' : 'secondary'}
                    onClick={() => onChange({ font_underline: !draft.font_underline })}
                    aria-label="Garis Bawah"
                  >
                    <Icon name="Underline" size={13} />
                  </Button>
                </div>

                <div className="flex items-center gap-1">
                  {['left', 'center', 'right'].map((alignVal) => (
                    <Button
                      key={alignVal}
                      type="button"
                      size="sm"
                      variant={draft.text_align === alignVal ? 'primary' : 'secondary'}
                      onClick={() => onChange({ text_align: alignVal })}
                      aria-label={`Rata ${alignVal}`}
                    >
                      <Icon
                        name={
                          alignVal === 'left'
                            ? 'AlignLeft'
                            : alignVal === 'right'
                              ? 'AlignRight'
                              : 'AlignCenter'
                        }
                        size={13}
                      />
                    </Button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-text-secondary">Geser X</span>
                    <span className="font-mono text-text-muted">{draft.text_offset_x ?? 0} px</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={2}
                    value={draft.text_offset_x ?? 0}
                    onChange={(e) => onChange({ text_offset_x: Number(e.target.value) })}
                    className="w-full cursor-pointer accent-accent"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-text-secondary">Jarak Y</span>
                    <span className="font-mono text-text-muted">{draft.text_offset_y ?? 8} px</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={48}
                    step={2}
                    value={draft.text_offset_y ?? 8}
                    onChange={(e) => onChange({ text_offset_y: Number(e.target.value) })}
                    className="w-full cursor-pointer accent-accent"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-text-secondary">Spasi Huruf</span>
                    <span className="font-mono text-text-muted">{draft.letter_spacing ?? 0} px</span>
                  </div>
                  <input
                    type="range"
                    min={-2}
                    max={12}
                    step={1}
                    value={draft.letter_spacing ?? 0}
                    onChange={(e) => onChange({ letter_spacing: Number(e.target.value) })}
                    className="w-full cursor-pointer accent-accent"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

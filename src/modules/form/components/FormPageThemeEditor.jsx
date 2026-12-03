'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Badge } from '@ui/Badge';
import { Icon } from '@ui/Icon';
import { Toast } from '@ui/Toast';
import { buildDefaultPageTheme } from '../hooks/useFormBuilder';
import { saveGlobalPublicFormThemeAction } from '../actions/form-theme.action';
import { PublicFormBackground } from './PublicFormBackground';

export function FormPageThemeEditor({
  pageTheme = {},
  bgPreviewUrl = null,
  onUpdateTheme,
  onSelectBgImageBase64,
  onClearBgImage,
}) {
  const bgFileRef = useRef(null);
  const baseMode = pageTheme.base_mode || 'default';
  const gradientColors =
    Array.isArray(pageTheme.gradient_colors) && pageTheme.gradient_colors.length >= 2
      ? pageTheme.gradient_colors
      : ['#18181B', '#3F3F46'];

  const handleBgFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onSelectBgImageBase64(String(reader.result || ''));
      if (baseMode === 'default') {
        onUpdateTheme({ base_mode: 'image' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const updateGradientStop = (index, hexVal) => {
    const next = [...gradientColors];
    next[index] = hexVal;
    onUpdateTheme({ gradient_colors: next });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <Select
          label="Lapisan Dasar Latar Halaman Publik (/f/[slug])"
          value={baseMode}
          options={[
            { value: 'default', label: 'Default Tema Sistem (Otomatis Mengikuti Light / Dark)' },
            { value: 'solid', label: 'Warna Solid Kustom' },
            { value: 'gradient', label: 'Gradasi Warna (Atur Sudut Derajat)' },
            { value: 'image', label: 'Gambar Latar Belakang (BG Image)' },
          ]}
          onChange={(e) => {
            const nextMode = e.target.value;
            const patch = { base_mode: nextMode };
            if (nextMode === 'solid' && !pageTheme.solid_color) {
              patch.solid_color = '#E4E4E7';
            }
            onUpdateTheme(patch);
          }}
        />

        {baseMode === 'solid' && (
          <div className="flex items-center gap-3 rounded-lg border border-border-subtle bg-surface-muted p-3.5">
            <input
              type="color"
              value={pageTheme.solid_color || '#E4E4E7'}
              onChange={(e) => onUpdateTheme({ solid_color: e.target.value })}
              className="h-9 w-12 cursor-pointer rounded border border-border-strong bg-surface p-0.5"
            />
            <div className="flex-1">
              <Input
                label="Kode HEX Warna Latar"
                value={pageTheme.solid_color || '#E4E4E7'}
                onChange={(e) => onUpdateTheme({ solid_color: e.target.value })}
              />
            </div>
          </div>
        )}

        {baseMode === 'gradient' && (
          <div className="space-y-3 rounded-lg border border-border-subtle bg-surface-muted p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                  Warna Gradasi 1
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={gradientColors[0] || '#18181B'}
                    onChange={(e) => updateGradientStop(0, e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-border-strong bg-surface p-0.5"
                  />
                  <span className="font-mono text-xs text-text-secondary">
                    {gradientColors[0]}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                  Warna Gradasi 2
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={gradientColors[1] || '#3F3F46'}
                    onChange={(e) => updateGradientStop(1, e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-border-strong bg-surface p-0.5"
                  />
                  <span className="font-mono text-xs text-text-secondary">
                    {gradientColors[1]}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                  Sudut Gradasi ({Number(pageTheme.gradient_angle ?? 135)}°)
                </label>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={Number(pageTheme.gradient_angle ?? 135)}
                  onChange={(e) =>
                    onUpdateTheme({ gradient_angle: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-accent cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2.5 rounded-lg border border-border-subtle bg-surface-muted p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-text-primary">
                Gambar Latar Halaman (Bisa Dikombinasikan)
              </p>
              <p className="text-[11px] text-text-muted">
                Dikonversi otomatis ke WebP aman tanpa EXIF (Maks. 2 MB)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={bgFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleBgFile}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => bgFileRef.current?.click()}
              >
                <Icon name="Upload" size={13} />
                <span>{bgPreviewUrl ? 'Ganti BG Image' : 'Upload BG Image'}</span>
              </Button>
              {bgPreviewUrl && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={onClearBgImage}
                >
                  <Icon name="Trash2" size={13} />
                </Button>
              )}
            </div>
          </div>

          {bgPreviewUrl && (
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-text-secondary">
                  Transparansi Gambar ({Math.round(Number(pageTheme.bg_image_opacity ?? 0.45) * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={Number(pageTheme.bg_image_opacity ?? 0.45)}
                  onChange={(e) =>
                    onUpdateTheme({ bg_image_opacity: Number(e.target.value) })
                  }
                  className="w-full accent-accent cursor-pointer"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-text-secondary">
                  Redupkan Latar / Overlay ({Math.round(Number(pageTheme.bg_overlay_opacity ?? 0.25) * 100)}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  value={Number(pageTheme.bg_overlay_opacity ?? 0.25)}
                  onChange={(e) =>
                    onUpdateTheme({ bg_overlay_opacity: Number(e.target.value) })
                  }
                  className="w-full accent-accent cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>

        {/* Elemen Dekoratif Multi-Layer */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-2.5 rounded-lg border border-border-subtle bg-surface-muted p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(pageTheme.enable_blobs)}
                onChange={(e) => onUpdateTheme({ enable_blobs: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span>Tambahkan Elemen Blob</span>
            </label>

            {pageTheme.enable_blobs && (
              <div className="space-y-2 pt-1">
                <div>
                  <label className="block text-[11px] text-text-secondary">
                    Jumlah Blob: {Number(pageTheme.blob_count ?? 3)}
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={4}
                    step={1}
                    value={Number(pageTheme.blob_count ?? 3)}
                    onChange={(e) =>
                      onUpdateTheme({ blob_count: Number(e.target.value) })
                    }
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-text-secondary">
                    Intensitas Blob ({Math.round(Number(pageTheme.blob_opacity ?? 0.18) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.05}
                    max={0.55}
                    step={0.05}
                    value={Number(pageTheme.blob_opacity ?? 0.18)}
                    onChange={(e) =>
                      onUpdateTheme({ blob_opacity: Number(e.target.value) })
                    }
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={pageTheme.blob_colors?.[0] || '#2563EB'}
                    onChange={(e) =>
                      onUpdateTheme({
                        blob_colors: [
                          e.target.value,
                          pageTheme.blob_colors?.[1] || '#71717A',
                        ],
                      })
                    }
                    className="h-7 w-9 cursor-pointer rounded border border-border-strong bg-surface p-0.5"
                  />
                  <span className="text-[11px] text-text-muted">Warna Aksen Blob</span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5 rounded-lg border border-border-subtle bg-surface-muted p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(pageTheme.enable_pattern)}
                onChange={(e) => onUpdateTheme({ enable_pattern: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span>Tambahkan Pola Garis / Kotak</span>
            </label>

            {pageTheme.enable_pattern && (
              <div className="space-y-2 pt-1">
                <Select
                  label="Bentuk Pola"
                  value={pageTheme.pattern_type || 'grid'}
                  options={[
                    { value: 'grid', label: 'Kotak-kotak (Grid)' },
                    { value: 'lines_horizontal', label: 'Garis-garis Horizontal' },
                    { value: 'lines_diagonal', label: 'Garis-garis Diagonal' },
                    { value: 'dots', label: 'Titik-titik Halus (Dots)' },
                  ]}
                  onChange={(e) => onUpdateTheme({ pattern_type: e.target.value })}
                />
                <div>
                  <label className="block text-[11px] text-text-secondary">
                    Kerapatan ({Number(pageTheme.pattern_size ?? 28)} px)
                  </label>
                  <input
                    type="range"
                    min={16}
                    max={64}
                    step={4}
                    value={Number(pageTheme.pattern_size ?? 28)}
                    onChange={(e) =>
                      onUpdateTheme({ pattern_size: Number(e.target.value) })
                    }
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-text-secondary">
                    Ketebalan Pola ({Math.round(Number(pageTheme.pattern_opacity ?? 0.12) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.04}
                    max={0.4}
                    step={0.02}
                    value={Number(pageTheme.pattern_opacity ?? 0.12)}
                    onChange={(e) =>
                      onUpdateTheme({ pattern_opacity: Number(e.target.value) })
                    }
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pratinjau Real-Time Halaman Formulir Publik */}
      <div className="lg:col-span-5">
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-xs font-semibold text-text-secondary">
            Pratinjau Halaman Formulir Publik (/f/[slug])
          </p>
          <Badge variant="primary" showDot={false}>
            Berlaku di Semua Form
          </Badge>
        </div>
        <PublicFormBackground
          themeConfig={pageTheme}
          bgImageUrl={bgPreviewUrl}
          isPreview
          className="min-h-[320px] flex flex-col justify-center"
        >
          <div className="mx-auto w-full max-w-xs space-y-2.5">
            <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface/95 px-3 py-2 shadow-sm">
              <span className="text-[11px] font-bold text-text-primary">Portal Formulir</span>
              <span className="rounded border border-border-strong px-1.5 py-0.5 text-[10px] text-text-secondary">
                Light / Dark
              </span>
            </div>

            <div className="rounded-lg border border-border-subtle bg-surface p-3.5 shadow-sm space-y-2">
              <div className="h-2 w-20 rounded bg-accent" />
              <p className="text-xs font-bold text-text-primary">Judul Formulir Publik</p>
              <p className="text-[11px] text-text-muted">
                Kartu formulir selalu berada di lapisan atas (z-10) dan tetap jelas dibaca di atas kombinasi warna, gradasi, gambar, blob, maupun pola garis.
              </p>
              <div className="h-7 rounded border border-border-strong bg-surface-muted" />
              <div className="h-7 rounded bg-accent" />
            </div>
          </div>
        </PublicFormBackground>
      </div>
    </div>
  );
}

/**
 * Halaman Pengelola Tema & Latar Halaman Publik Global (Berlaku untuk seluruh /f/[slug]).
 */
export function GlobalFormThemeManager({
  initialThemeConfig = {},
  initialBgSignedUrl = null,
  initialBgImagePath = null,
}) {
  const router = useRouter();
  const [pageTheme, setPageTheme] = useState(() => ({
    ...buildDefaultPageTheme(),
    ...(initialThemeConfig || {}),
  }));
  const [bgImagePath, setBgImagePath] = useState(initialBgImagePath || null);
  const [bgImageBase64, setBgImageBase64] = useState(null);
  const [bgPreviewUrl, setBgPreviewUrl] = useState(initialBgSignedUrl || null);
  const [clearBgImage, setClearBgImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  const handleUpdateTheme = (patch) => {
    setPageTheme((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectBgImageBase64 = (dataUrl) => {
    setBgImageBase64(dataUrl);
    setBgPreviewUrl(dataUrl);
    setClearBgImage(false);
  };

  const handleClearBgImage = () => {
    setBgImageBase64(null);
    setBgPreviewUrl(null);
    setBgImagePath(null);
    setClearBgImage(true);
    setPageTheme((prev) => ({
      ...prev,
      bg_image_path: null,
      base_mode: prev.base_mode === 'image' ? 'default' : prev.base_mode,
    }));
  };

  const handleResetDefault = () => {
    setPageTheme(buildDefaultPageTheme());
    setBgImageBase64(null);
    setBgPreviewUrl(null);
    setBgImagePath(null);
    setClearBgImage(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saveGlobalPublicFormThemeAction({
        theme_json: pageTheme,
        bg_image_path: bgImagePath,
        bg_image_base64: bgImageBase64,
        clear_bg_image: clearBgImage,
      });

      if (!res?.ok) {
        setToast({
          open: true,
          type: 'error',
          title: 'Gagal Menyimpan Tema Halaman Publik',
          message: res?.error || 'Tidak dapat menyimpan perubahan tema.',
        });
        return;
      }

      setBgImagePath(res.settings?.bg_image_path || null);
      setBgImageBase64(null);
      setClearBgImage(false);

      setToast({
        open: true,
        type: 'success',
        title: 'Tema Halaman Publik Tersimpan',
        message: 'Pengaturan warna & latar kini otomatis berlaku pada seluruh formulir publik (/f/[slug]).',
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSave}>
        <Card
          title="Kustomisasi Tampilan & Latar Halaman Publik Global"
          subtitle="Pengaturan warna solid, gradasi + sudut derajat, gambar latar (BG Image), elemen blob, dan pola garis/kotak-kotak di bawah ini otomatis berlaku pada seluruh halaman formulir publik (/f/[slug])"
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResetDefault}
              >
                <Icon name="RotateCcw" size={13} />
                <span>Reset ke Default</span>
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                <Icon name="Save" size={14} />
                <span>Simpan Tema Semua Form</span>
              </Button>
            </div>
          }
        >
          <FormPageThemeEditor
            pageTheme={pageTheme}
            bgPreviewUrl={bgPreviewUrl}
            onUpdateTheme={handleUpdateTheme}
            onSelectBgImageBase64={handleSelectBgImageBase64}
            onClearBgImage={handleClearBgImage}
          />
        </Card>
      </form>

      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}

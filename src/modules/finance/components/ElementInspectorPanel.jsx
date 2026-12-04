'use client';

import Link from 'next/link';
import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import {
  AVAILABLE_DOCUMENT_BINDINGS,
  TEMPLATE_FONT_OPTIONS,
} from '../services/canvas-serializer';

function downscaleElementImageToWebp(file, maxDim = 640) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(24, Math.round(img.width * ratio));
        const h = Math.max(24, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ElementInspectorPanel({
  selectedElement,
  onUpdateElement,
  onRemoveElement,
  paperWidthMm,
  paperHeightMm,
  onPaperSizeChange,
  bgColor,
  textColor,
  bgFit,
  bgOpacity = 100,
  bgOverlayDim = 0,
  hasBackgroundImage,
  onColorsChange,
  onBgFitChange,
  onBgOpacityChange,
  onBgOverlayDimChange,
  onOpenBackgroundModal,
  onClearBackground,
  qrDesignTemplates = [],
}) {
  const isTextLike =
    selectedElement?.type === 'text' || selectedElement?.type === 'binding';

  const handleElementImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedElement) return;
    if (file.size > 2 * 1024 * 1024) return;
    try {
      const webpDataUrl = await downscaleElementImageToWebp(file);
      onUpdateElement(selectedElement.id, { imageDataUrl: webpDataUrl });
    } catch {
      // Abaikan jika gambar tidak dapat diproses
    } finally {
      e.target.value = '';
    }
  };

  const handleInsertDynamicToken = (fieldKey, targetProp) => {
    if (!selectedElement || !fieldKey) return;
    const currentVal = String(selectedElement[targetProp] || '');
    const token = `{{${fieldKey}}}`;
    const nextVal = currentVal ? `${currentVal}${token}` : token;
    onUpdateElement(selectedElement.id, { [targetProp]: nextVal });
  };

  return (
    <div className="space-y-4">
      <Card
        title="Kertas, Warna & Gambar Latar"
        subtitle="Pengaturan latar belakang, transparansi, dan efek redup dokumen"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Lebar (mm)"
              type="number"
              min={58}
              max={420}
              value={paperWidthMm}
              onChange={(e) =>
                onPaperSizeChange({
                  width: Number(e.target.value || 210),
                  height: paperHeightMm,
                })
              }
            />
            <Input
              label="Tinggi (mm)"
              type="number"
              min={58}
              max={594}
              value={paperHeightMm}
              onChange={(e) =>
                onPaperSizeChange({
                  width: paperWidthMm,
                  height: Number(e.target.value || 148),
                })
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Warna Latar
              </label>
              <div className="flex items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 py-1.5">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => onColorsChange({ bgColor: e.target.value, textColor })}
                  className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="font-mono text-xs uppercase text-text-primary">{bgColor}</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Warna Teks Utama
              </label>
              <div className="flex items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 py-1.5">
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => onColorsChange({ bgColor, textColor: e.target.value })}
                  className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="font-mono text-xs uppercase text-text-primary">{textColor}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border-subtle pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">Gambar Latar (DB)</span>
              {hasBackgroundImage && (
                <button
                  type="button"
                  onClick={onClearBackground}
                  className="text-[11px] font-medium text-danger hover:underline cursor-pointer"
                >
                  Hapus Gambar
                </button>
              )}
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={onOpenBackgroundModal}
            >
              <Icon name="Upload" size={14} />
              <span>{hasBackgroundImage ? 'Ganti / Edit Gambar Latar' : 'Unggah Gambar Latar'}</span>
            </Button>

            {hasBackgroundImage && (
              <div className="space-y-3 rounded-md border border-border-subtle bg-surface-muted p-2.5">
                <Select
                  label="Penyesuaian Gambar"
                  value={bgFit}
                  options={[
                    { value: 'cover', label: 'Penuhi Kertas (Cover)' },
                    { value: 'contain', label: 'Utuh Proporsional (Contain)' },
                    { value: 'stretch', label: 'Rentangkan Penuh (Stretch)' },
                  ]}
                  onChange={(e) => onBgFitChange(e.target.value)}
                />

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary">Transparansi Gambar</span>
                    <span className="font-mono text-text-primary">{bgOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={bgOpacity}
                    onChange={(e) => onBgOpacityChange(Number(e.target.value))}
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary">Tutupi / Redupkan Latar</span>
                    <span className="font-mono text-text-primary">{bgOverlayDim}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={85}
                    step={5}
                    value={bgOverlayDim}
                    onChange={(e) => onBgOverlayDimChange(Number(e.target.value))}
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Card
        title="Properti & Tipografi Elemen"
        subtitle="Klik elemen di kanvas untuk mengatur posisi, font, gambar, QR, atau barcode"
      >
        {!selectedElement ? (
          <p className="py-3 text-center text-xs text-text-muted">
            Pilih salah satu elemen pada kanvas.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Posisi X (mm)"
                type="number"
                value={selectedElement.x}
                onChange={(e) =>
                  onUpdateElement(selectedElement.id, { x: Number(e.target.value || 0) })
                }
              />
              <Input
                label="Posisi Y (mm)"
                type="number"
                value={selectedElement.y}
                onChange={(e) =>
                  onUpdateElement(selectedElement.id, { y: Number(e.target.value || 0) })
                }
              />
            </div>

            {/* TEKS STATIS */}
            {selectedElement.type === 'text' && (
              <Input
                label="Teks Statis"
                value={selectedElement.text || ''}
                onChange={(e) =>
                  onUpdateElement(selectedElement.id, { text: e.target.value })
                }
              />
            )}

            {/* FIELD DATA DINAMIS */}
            {selectedElement.type === 'binding' && (
              <Select
                label="Field Data Dinamis"
                value={selectedElement.bindingKey || 'document_number'}
                options={AVAILABLE_DOCUMENT_BINDINGS.map((b) => ({
                  value: b.key,
                  label: b.label,
                }))}
                onChange={(e) =>
                  onUpdateElement(selectedElement.id, { bindingKey: e.target.value })
                }
              />
            )}

            {/* TIPOGRAFI KHUSUS TEKS & FIELD DINAMIS */}
            {isTextLike && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Select
                    label="Jenis Font"
                    value={selectedElement.fontFamily || 'poppins'}
                    options={TEMPLATE_FONT_OPTIONS.map((f) => ({
                      value: f.value,
                      label: f.label,
                    }))}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, { fontFamily: e.target.value })
                    }
                  />
                  <Input
                    label="Ukuran Huruf (pt)"
                    type="number"
                    min={8}
                    max={48}
                    value={selectedElement.fontSize || 11}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        fontSize: Number(e.target.value || 11),
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    Style Font & Perataan
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="inline-flex rounded-md border border-border-strong bg-surface p-0.5">
                      <button
                        type="button"
                        title="Tebal (Bold)"
                        onClick={() =>
                          onUpdateElement(selectedElement.id, {
                            bold: !selectedElement.bold,
                          })
                        }
                        className={`flex h-7 w-8 items-center justify-center rounded transition-colors cursor-pointer ${
                          selectedElement.bold
                            ? 'bg-accent text-accent-contrast'
                            : 'text-text-secondary hover:bg-surface-muted'
                        }`}
                      >
                        <Icon name="Bold" size={14} />
                      </button>
                      <button
                        type="button"
                        title="Miring (Italic)"
                        onClick={() =>
                          onUpdateElement(selectedElement.id, {
                            italic: !selectedElement.italic,
                          })
                        }
                        className={`flex h-7 w-8 items-center justify-center rounded transition-colors cursor-pointer ${
                          selectedElement.italic
                            ? 'bg-accent text-accent-contrast'
                            : 'text-text-secondary hover:bg-surface-muted'
                        }`}
                      >
                        <Icon name="Italic" size={14} />
                      </button>
                      <button
                        type="button"
                        title="Garis Bawah (Underline)"
                        onClick={() =>
                          onUpdateElement(selectedElement.id, {
                            underline: !selectedElement.underline,
                          })
                        }
                        className={`flex h-7 w-8 items-center justify-center rounded transition-colors cursor-pointer ${
                          selectedElement.underline
                            ? 'bg-accent text-accent-contrast'
                            : 'text-text-secondary hover:bg-surface-muted'
                        }`}
                      >
                        <Icon name="Underline" size={14} />
                      </button>
                    </div>

                    <div className="inline-flex rounded-md border border-border-strong bg-surface p-0.5">
                      {[
                        { value: 'left', icon: 'AlignLeft', title: 'Rata Kiri' },
                        { value: 'center', icon: 'AlignCenter', title: 'Rata Tengah' },
                        { value: 'right', icon: 'AlignRight', title: 'Rata Kanan' },
                      ].map((al) => (
                        <button
                          key={al.value}
                          type="button"
                          title={al.title}
                          onClick={() =>
                            onUpdateElement(selectedElement.id, { align: al.value })
                          }
                          className={`flex h-7 w-8 items-center justify-center rounded transition-colors cursor-pointer ${
                            (selectedElement.align || 'left') === al.value
                              ? 'bg-accent text-accent-contrast'
                              : 'text-text-secondary hover:bg-surface-muted'
                          }`}
                        >
                          <Icon name={al.icon} size={14} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-text-secondary">
                      Warna Teks Elemen
                    </label>
                    {selectedElement.color && (
                      <button
                        type="button"
                        onClick={() => onUpdateElement(selectedElement.id, { color: null })}
                        className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
                      >
                        Ikuti Utama
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 py-1.5">
                    <input
                      type="color"
                      value={selectedElement.color || textColor}
                      onChange={(e) =>
                        onUpdateElement(selectedElement.id, { color: e.target.value })
                      }
                      className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs uppercase text-text-primary">
                      {selectedElement.color || `${textColor} (Utama)`}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* ELEMEN GAMBAR (LOGO / STEMPEL / TTD) */}
            {selectedElement.type === 'image' && (
              <div className="space-y-3 rounded-md border border-border-subtle bg-surface-muted p-3">
                <label className="flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border-strong bg-surface p-3 text-center hover:border-accent transition-colors cursor-pointer">
                  <Icon name="ImagePlus" size={16} className="text-text-secondary" />
                  <span className="text-xs font-medium text-text-primary">
                    {selectedElement.imageDataUrl ? 'Ganti Gambar Elemen' : 'Unggah Gambar (Maks 2MB)'}
                  </span>
                  <span className="text-[10px] text-text-muted">PNG, JPG, WebP (Logo, Stempel, TTD)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleElementImageUpload}
                    className="hidden"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Lebar (mm)"
                    type="number"
                    min={10}
                    max={380}
                    value={selectedElement.widthMm || 35}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        widthMm: Number(e.target.value || 35),
                      })
                    }
                  />
                  <Input
                    label="Tinggi (mm)"
                    type="number"
                    min={8}
                    max={380}
                    value={selectedElement.heightMm || 20}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        heightMm: Number(e.target.value || 20),
                      })
                    }
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary">Opasitas Gambar</span>
                    <span className="font-mono text-text-primary">
                      {selectedElement.opacity ?? 100}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={selectedElement.opacity ?? 100}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        opacity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-accent cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* ELEMEN QR CODE FLEKSIBEL */}
            {selectedElement.type === 'qr' && (
              <div className="space-y-3 rounded-md border border-border-subtle bg-surface-muted p-3">
                <Select
                  label="Sumber Isi QR Code"
                  value={selectedElement.qrMode || 'hmac'}
                  options={[
                    { value: 'hmac', label: 'QR Validasi HMAC-SHA256 (Otomatis)' },
                    { value: 'custom', label: 'Teks / Link URL Statis' },
                    { value: 'dynamic', label: 'Data Dinamis / Template ({{field}})' },
                  ]}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, { qrMode: e.target.value })
                  }
                />

                {selectedElement.qrMode === 'custom' && (
                  <Input
                    label="Isi Teks atau Link URL QR"
                    placeholder="https://domainanda.com/info"
                    value={selectedElement.qrContent || ''}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, { qrContent: e.target.value })
                    }
                  />
                )}

                {selectedElement.qrMode === 'dynamic' && (
                  <div className="space-y-2.5">
                    <Input
                      label="Template / Link Dinamis QR"
                      placeholder="https://domain.com/cek/{{document_number}}"
                      value={selectedElement.qrContent || ''}
                      onChange={(e) =>
                        onUpdateElement(selectedElement.id, { qrContent: e.target.value })
                      }
                    />
                    <Select
                      label="Sisipkan Field Data Dinamis"
                      value=""
                      options={[
                        { value: '', label: '+ Pilih field untuk disisipkan...' },
                        ...AVAILABLE_DOCUMENT_BINDINGS.map((b) => ({
                          value: b.key,
                          label: `${b.label} ({{${b.key}}})`,
                        })),
                      ]}
                      onChange={(e) => {
                        if (e.target.value) {
                          handleInsertDynamicToken(e.target.value, 'qrContent');
                        }
                      }}
                    />
                  </div>
                )}

                <Select
                  label="Template Gaya QR Code"
                  value={selectedElement.qrTemplateId || ''}
                  options={[
                    { value: '', label: 'Standar Hitam-Putih (Bawaan)' },
                    ...qrDesignTemplates
                      .filter((tpl) => tpl.id)
                      .map((tpl) => ({
                        value: tpl.id,
                        label: tpl.is_default ? `${tpl.name} (Default)` : tpl.name,
                      })),
                  ]}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, {
                      qrTemplateId: e.target.value || null,
                    })
                  }
                />

                <div className="flex items-center justify-between text-[11px] text-text-muted">
                  <span>Gaya template diambil dari modul Desain QR Code.</span>
                  <Link href="/qrcode/design" className="text-accent underline hover:opacity-80">
                    Kelola Gaya QR
                  </Link>
                </div>

                <Input
                  label="Ukuran QR (mm)"
                  type="number"
                  min={14}
                  max={90}
                  value={selectedElement.sizeMm || 30}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, {
                      sizeMm: Number(e.target.value || 30),
                    })
                  }
                />
              </div>
            )}

            {/* ELEMEN BARCODE CODE128 */}
            {selectedElement.type === 'barcode' && (
              <div className="space-y-3 rounded-md border border-border-subtle bg-surface-muted p-3">
                <Select
                  label="Sumber Isi Barcode (Code128)"
                  value={selectedElement.barcodeMode || 'binding'}
                  options={[
                    { value: 'binding', label: 'Field Data Dinamis' },
                    { value: 'custom', label: 'Teks / Kode Kustom (Dukung {{field}})' },
                  ]}
                  onChange={(e) =>
                    onUpdateElement(selectedElement.id, { barcodeMode: e.target.value })
                  }
                />

                {(selectedElement.barcodeMode || 'binding') === 'binding' ? (
                  <Select
                    label="Field Data Barcode"
                    value={selectedElement.bindingKey || 'document_number'}
                    options={AVAILABLE_DOCUMENT_BINDINGS.map((b) => ({
                      value: b.key,
                      label: b.label,
                    }))}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, { bindingKey: e.target.value })
                    }
                  />
                ) : (
                  <Input
                    label="Teks / Template Kode Barcode"
                    placeholder="INV-{{transaction_number}}"
                    value={selectedElement.barcodeContent || ''}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, { barcodeContent: e.target.value })
                    }
                  />
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Lebar (mm)"
                    type="number"
                    min={24}
                    max={200}
                    value={selectedElement.widthMm || 58}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        widthMm: Number(e.target.value || 58),
                      })
                    }
                  />
                  <Input
                    label="Tinggi (mm)"
                    type="number"
                    min={10}
                    max={60}
                    value={selectedElement.heightMm || 16}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, {
                        heightMm: Number(e.target.value || 16),
                      })
                    }
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedElement.showValue !== false}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, { showValue: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-accent"
                  />
                  <span>Tampilkan teks kode di bawah barcode</span>
                </label>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-text-secondary">
                      Warna Garis Barcode
                    </label>
                    {selectedElement.color && (
                      <button
                        type="button"
                        onClick={() => onUpdateElement(selectedElement.id, { color: null })}
                        className="text-[11px] text-text-muted hover:text-text-primary cursor-pointer"
                      >
                        Ikuti Utama
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 py-1.5">
                    <input
                      type="color"
                      value={selectedElement.color || textColor}
                      onChange={(e) =>
                        onUpdateElement(selectedElement.id, { color: e.target.value })
                      }
                      className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-xs uppercase text-text-primary">
                      {selectedElement.color || `${textColor} (Utama)`}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <Button
              variant="danger"
              size="sm"
              className="w-full"
              onClick={() => onRemoveElement(selectedElement.id)}
            >
              <Icon name="Trash2" size={14} />
              <span>Hapus Elemen</span>
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

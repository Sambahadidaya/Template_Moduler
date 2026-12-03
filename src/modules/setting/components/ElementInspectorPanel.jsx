'use client';

import { Card } from '@ui/Card';
import { Input } from '@ui/Input';
import { Select } from '@ui/Select';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import { AVAILABLE_DOCUMENT_BINDINGS } from '../services/canvas-serializer';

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
}) {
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
                  <p className="text-[10px] text-text-muted">
                    Turunkan persentase agar gambar tampak transparan dan tulisan mudah dibaca.
                  </p>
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
                  <p className="text-[10px] text-text-muted">
                    Menambahkan lapisan penutup redup di atas gambar latar.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Card
        title="Properti & Tipografi Elemen"
        subtitle="Klik elemen di kanvas untuk mengatur posisi, jenis font, dan style"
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

            {selectedElement.type === 'text' && (
              <Input
                label="Teks Statis"
                value={selectedElement.text || ''}
                onChange={(e) =>
                  onUpdateElement(selectedElement.id, { text: e.target.value })
                }
              />
            )}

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

            {selectedElement.type !== 'qr' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Select
                    label="Jenis Font"
                    value={selectedElement.fontFamily || 'helvetica'}
                    options={[
                      { value: 'helvetica', label: 'Helvetica (Sans)' },
                      { value: 'times', label: 'Times Roman (Serif)' },
                      { value: 'courier', label: 'Courier (Mono)' },
                    ]}
                    onChange={(e) =>
                      onUpdateElement(selectedElement.id, { fontFamily: e.target.value })
                    }
                  />
                  <Input
                    label="Ukuran Huruf (pt)"
                    type="number"
                    min={8}
                    max={36}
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
            ) : (
              <Input
                label="Ukuran QR (mm)"
                type="number"
                min={16}
                max={60}
                value={selectedElement.sizeMm || 30}
                onChange={(e) =>
                  onUpdateElement(selectedElement.id, {
                    sizeMm: Number(e.target.value || 30),
                  })
                }
              />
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

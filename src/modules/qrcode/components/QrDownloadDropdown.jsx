'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui/Button';
import { Icon } from '@ui/Icon';
import {
  QR_DOWNLOAD_FORMATS,
  downloadStyledQrImage,
} from '../services/qr-export-client';
import { cn } from '@/lib/cn';

/**
 * Tombol Unduh QR Code Multi-Format (Default: PNG) dengan pilihan dropdown <ul><li>
 * untuk format PNG, SVG, JPEG, dan JPG.
 */
export function QrDownloadDropdown({
  content,
  design,
  bindings = {},
  filenameBase = 'qrcode',
  size = 'sm',
  variant = 'primary',
  align = 'right',
  placement = 'top',
  onDownloaded,
  onError,
}) {
  const [selectedFormat, setSelectedFormat] = useState('png');
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const executeDownload = async (formatToUse = selectedFormat) => {
    if (downloading) return;
    setDownloading(true);
    setOpen(false);
    try {
      const res = await downloadStyledQrImage({
        content,
        design,
        bindings,
        filenameBase,
        format: formatToUse,
      });
      if (typeof onDownloaded === 'function') {
        onDownloaded(res.filename, formatToUse);
      }
    } catch (err) {
      if (typeof onError === 'function') {
        onError(err?.message || 'Gagal mengunduh gambar QR Code.');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-stretch">
      <Button
        type="button"
        variant={variant}
        size={size}
        loading={downloading}
        onClick={() => executeDownload(selectedFormat)}
        className="rounded-r-none border-r border-border-strong/30"
      >
        <Icon name="Download" size={14} />
        <span>Unduh {selectedFormat.toUpperCase()}</span>
      </Button>

      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={downloading}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Pilih format gambar QR"
        onClick={() => setOpen((prev) => !prev)}
        className="rounded-l-none px-2"
      >
        <Icon
          name={
            placement === 'top'
              ? open
                ? 'ChevronDown'
                : 'ChevronUp'
              : open
                ? 'ChevronUp'
                : 'ChevronDown'
          }
          size={14}
        />
      </Button>

      {open && (
        <ul
          role="menu"
          aria-label="Format unduhan QR Code"
          className={cn(
            'absolute z-50 w-52 rounded-md border border-border-strong bg-elevated p-1 shadow-lg',
            placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
            align === 'left' ? 'left-0' : 'right-0'
          )}
        >
          {QR_DOWNLOAD_FORMATS.map((fmt) => {
            const isActive = fmt.value === selectedFormat;
            return (
              <li key={fmt.value} role="none">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSelectedFormat(fmt.value);
                    executeDownload(fmt.value);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors',
                    isActive
                      ? 'bg-surface-muted font-semibold text-text-primary'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                  )}
                >
                  <div>
                    <p className="font-semibold text-text-primary">.{fmt.label}</p>
                    <p className="text-[11px] text-text-muted">{fmt.description}</p>
                  </div>
                  {isActive && <Icon name="Check" size={14} className="shrink-0 text-accent" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from './Button';
import { Icon } from './Icon';
import { exportTabularDataAction } from '@/actions/export.action';

/**
 * Tombol Cetak / Ekspor dengan Dropdown ul > li untuk mengunduh PDF atau Excel (.xlsx).
 * Mendukung baik satu tabel (columns/rows/footerRow) maupun multi-tabel (sections).
 */
export function ExportMenu({
  moduleId,
  pagePath,
  title,
  subtitle = '',
  filenameBase = 'laporan',
  label = 'Cetak',
  excelSheetMode = 'stacked',
  columns = [],
  rows = [],
  footerRow = null,
  sections = null,
}) {
  const [open, setOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleExport = async (format) => {
    setOpen(false);
    setErrorMsg('');
    setExportingFormat(format);
    try {
      const payload = {
        format,
        moduleId,
        pagePath,
        title,
        subtitle,
        filenameBase,
        excelSheetMode,
      };

      if (Array.isArray(sections) && sections.length > 0) {
        payload.sections = sections;
      } else {
        payload.columns = columns;
        payload.rows = rows;
        payload.footerRow = footerRow;
      }

      const res = await exportTabularDataAction(payload);

      if (!res?.ok) {
        setErrorMsg(res?.error || 'Gagal mencetak dokumen.');
        return;
      }

      const byteChars = window.atob(res.base64Data);
      const byteArray = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i += 1) {
        byteArray[i] = byteChars.charCodeAt(i);
      }

      const blob = new Blob([byteArray], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingFormat('');
    }
  };

  return (
    <div ref={wrapperRef} className="relative inline-block text-left">
      <Button
        variant="secondary"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        loading={Boolean(exportingFormat)}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Icon name="Download" size={13} />
        <span>{label}</span>
        <Icon name="ChevronDown" size={13} />
      </Button>

      {errorMsg && (
        <p className="mt-1 text-[11px] font-medium text-danger">{errorMsg}</p>
      )}

      {open && (
        <ul
          role="menu"
          aria-label="Pilihan format cetak"
          className="absolute right-0 z-30 mt-1 w-48 rounded-md border border-border-strong bg-elevated py-1 text-xs text-text-primary shadow-md"
        >
          <li role="none">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleExport('pdf')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Icon name="FileText" size={14} className="text-text-secondary" />
              <span>Cetak PDF (.pdf)</span>
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleExport('xlsx')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Icon name="FileSpreadsheet" size={14} className="text-text-secondary" />
              <span>Ekspor Excel (.xlsx)</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

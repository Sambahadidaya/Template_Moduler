import { cn } from '@/lib/cn';

export function ResponsiveDataTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  emptyMessage = 'Belum ada data.',
  footerRow = null,
  className = '',
}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border-strong bg-surface-muted px-4 py-7 text-center text-xs text-text-muted">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={cn('w-full', className)}>
      <div className="hidden md:block overflow-x-auto rounded-md border border-border-subtle">
        <table className="w-full border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-border-subtle bg-surface-muted text-text-secondary">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-3 py-2 font-semibold',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center'
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle bg-surface">
            {rows.map((row, idx) => (
              <tr
                key={String(row[rowKey] ?? idx)}
                className="hover:bg-surface-muted/70 transition-colors"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-3 py-2 text-text-primary align-middle',
                      col.align === 'right' && 'text-right font-mono',
                      col.align === 'center' && 'text-center'
                    )}
                  >
                    {typeof col.render === 'function' ? col.render(row) : row[col.key] ?? '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footerRow && (
            <tfoot>
              <tr className="border-t-2 border-border-strong bg-surface-muted font-semibold text-text-primary">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-3 py-2',
                      col.align === 'right' && 'text-right font-mono',
                      col.align === 'center' && 'text-center'
                    )}
                  >
                    {footerRow[col.key] ?? ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="space-y-2 md:hidden">
        {rows.map((row, idx) => (
          <div
            key={String(row[rowKey] ?? idx)}
            className="rounded-md border border-border-subtle bg-surface p-3 space-y-1.5"
          >
            {columns.map((col) => (
              <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                <span className="text-text-muted">{col.header}</span>
                <div className="text-right font-medium text-text-primary">
                  {typeof col.render === 'function' ? col.render(row) : row[col.key] ?? '-'}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

import { cn } from '@/lib/cn';

export function SkeletonBlock({ className = '', delayMs = 0 }) {
  const style = delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined;
  return (
    <div
      aria-hidden="true"
      style={style}
      className={cn('wm1-skeleton rounded', className)}
    />
  );
}

export function SkeletonStatGrid({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-md border border-border-subtle bg-surface p-4 space-y-2.5"
        >
          <SkeletonBlock className="h-3 w-24" delayMs={idx * 90} />
          <SkeletonBlock className="h-6 w-36" delayMs={idx * 90 + 60} />
          <SkeletonBlock className="h-3 w-20" delayMs={idx * 90 + 120} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 5 }) {
  return (
    <div className="rounded-md border border-border-subtle bg-surface">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
        <SkeletonBlock className="h-4 w-44" delayMs={0} />
        <SkeletonBlock className="h-8 w-28" delayMs={80} />
      </div>
      <div className="p-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid grid-cols-5 gap-3">
            {Array.from({ length: cols }).map((__, cIdx) => (
              <SkeletonBlock
                key={cIdx}
                className="h-4 w-full"
                delayMs={rIdx * 75 + cIdx * 35}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageDashboardSkeleton() {
  return (
    <div role="status" aria-label="Memuat halaman" className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <SkeletonBlock className="h-5 w-48" delayMs={0} />
          <SkeletonBlock className="h-3 w-72" delayMs={70} />
        </div>
        <SkeletonBlock className="h-8 w-28" delayMs={140} />
      </div>
      <SkeletonStatGrid count={4} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-md border border-border-subtle bg-surface p-4 space-y-3">
          <SkeletonBlock className="h-4 w-52" delayMs={120} />
          <SkeletonBlock className="h-56 w-full" delayMs={200} />
        </div>
        <div className="lg:col-span-4 rounded-md border border-border-subtle bg-surface p-4 space-y-3">
          <SkeletonBlock className="h-4 w-36" delayMs={180} />
          <SkeletonBlock className="h-56 w-full" delayMs={260} />
        </div>
      </div>
    </div>
  );
}

export function PageTableSkeleton() {
  return (
    <div role="status" aria-label="Memuat tabel data" className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <SkeletonBlock className="h-5 w-52" delayMs={0} />
          <SkeletonBlock className="h-3 w-80" delayMs={70} />
        </div>
        <div className="flex gap-2">
          <SkeletonBlock className="h-8 w-24" delayMs={120} />
          <SkeletonBlock className="h-8 w-28" delayMs={180} />
        </div>
      </div>
      <SkeletonTable rows={7} cols={5} />
    </div>
  );
}

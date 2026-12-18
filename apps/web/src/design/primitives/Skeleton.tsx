// OWNER: Tirth (apps/web). Shimmering loading skeletons.

export function PartyListSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      <div className="ds-surface-solid rounded-[var(--radius-lg)] p-4">
        <div className="ds-skeleton h-3 w-24" />
        <div className="ds-skeleton mt-2 h-8 w-36" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="ds-surface-solid flex items-center justify-between rounded-[var(--radius-lg)] p-3.5">
          <div className="flex items-center gap-3">
            <div className="ds-skeleton h-11 w-11 rounded-full" />
            <div>
              <div className="ds-skeleton h-4 w-32" />
              <div className="ds-skeleton mt-2 h-3 w-20" />
            </div>
          </div>
          <div className="ds-skeleton h-5 w-16" />
        </div>
      ))}
    </div>
  );
}

export function LedgerSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      <div className="ds-surface-paper rounded-[var(--radius-lg)] p-5">
        <div className="ds-skeleton h-6 w-40" />
        <div className="ds-skeleton mt-3 h-9 w-28" />
        <div className="mt-4 flex gap-2">
          <div className="ds-skeleton h-12 flex-1 rounded-[var(--radius-md)]" />
          <div className="ds-skeleton h-12 flex-1 rounded-[var(--radius-md)]" />
        </div>
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="ds-surface-paper rounded-[var(--radius-lg)] p-4">
          <div className="ds-skeleton h-3 w-24" />
          <div className="ds-skeleton mt-2 h-4 w-56" />
        </div>
      ))}
    </div>
  );
}

export function TodaySkeleton() {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      <div className="ds-surface-frost rounded-[var(--radius-lg)] p-5">
        <div className="ds-skeleton h-3 w-28" />
        <div className="ds-skeleton mt-2 h-11 w-40" />
        <div className="ds-skeleton mt-5 h-16 w-full" />
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="ds-surface-solid rounded-[var(--radius-lg)] p-3.5">
            <div className="ds-skeleton h-3 w-14" />
            <div className="ds-skeleton mt-2 h-6 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CounterSkeleton() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6" aria-hidden="true">
      <div className="ds-skeleton h-28 w-28 rounded-full" />
      <div className="ds-skeleton h-4 w-48" />
      <div className="ds-skeleton h-3 w-64" />
    </div>
  );
}

// OWNER: Tirth (apps/web). NotFound fallback route.
import { useApp } from '../app/Providers';
import { EmptyState } from '../design/primitives';

export default function NotFound() {
  const { strings: s } = useApp();
  return (
    <div className="flex h-full items-center justify-center p-4">
      <EmptyState
        illustration="ledger"
        title={s.notFoundTitle}
        body={s.notFoundBody}
        actionLabel={s.goHome}
        actionTo="/"
      />
    </div>
  );
}

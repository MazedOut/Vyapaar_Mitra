// OWNER: Tirth (apps/web). Top-level ErrorBoundary with localized recovery screen.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Surface } from '../design/primitives';
import { STRINGS, type UiLang } from '../i18n/strings';

interface Props {
  children: ReactNode;
  uiLang?: UiLang;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo): void {
    // Keep internal stack traces out of user-facing recovery UI.
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const s = STRINGS[this.props.uiLang ?? 'hinglish'];
    return (
      <div className="flex min-h-dvh items-center justify-center p-6" style={{ background: 'var(--surface-1)', color: 'var(--ink)' }}>
        <Surface variant="elevated" radius="xl" className="max-w-sm p-6 text-center">
          <div
            className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full"
            style={{ background: 'var(--due-soft)', color: 'var(--due)' }}
          >
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="ds-display text-xl font-semibold">{s.boundaryTitle}</h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--ink-muted)' }}>{s.boundaryBody}</p>
          <Button variant="primary" fullWidth className="mt-5" onClick={() => window.location.reload()}>
            {s.reloadApp}
          </Button>
        </Surface>
      </div>
    );
  }
}

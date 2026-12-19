// Shared formatting, CSV export, and chart animation helpers (reuses existing theme CSS vars).
import { toCsv } from '@vyapaar/core';

export const formatInrExact = (value: number): string => {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  const abs = Math.abs(rounded).toLocaleString('en-IN');
  return `${rounded < 0 ? '-' : ''}₹${abs}`;
};

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): void {
  const csv = toCsv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const CHART_ANIM_MS = 600;
export const CHART_EASING = 'ease-out' as const;

/** Existing semantic theme tokens used in Recharts (respects both light Parchment and dark Night themes). */
export const CHART_COLORS = {
  cash: 'var(--received)',
  upi: 'var(--ink)',
  card: 'var(--accent-fill)',
  udhaar: 'var(--due)',
  prev: 'var(--ink-muted)',
  grid: 'var(--line-subtle)',
  axis: 'var(--ink-muted)',
  surface: 'var(--surface-solid)',
  border: 'var(--line)',
};

export const TOOLTIP_STYLE = {
  backgroundColor: 'var(--surface-solid)',
  borderColor: 'var(--line)',
  color: 'var(--ink)',
  borderRadius: '12px',
  fontSize: '12px',
  boxShadow: 'var(--shadow-card)',
};

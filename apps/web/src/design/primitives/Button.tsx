// OWNER: Tirth (apps/web). Button primitive (48px+ touch target, semantic variants).
import { forwardRef, type ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'seal' | 'received' | 'due';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

const variantStyle: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    background: 'var(--accent-fill)',
    color: 'var(--accent-on-fill)',
    borderColor: 'transparent',
  },
  outline: {
    background: 'var(--surface-solid)',
    color: 'var(--ink)',
    borderColor: 'var(--line)',
  },
  ghost: {
    background: 'var(--accent-soft)',
    color: 'var(--accent-ink)',
    borderColor: 'transparent',
  },
  seal: {
    background: 'var(--seal-fill)',
    color: 'var(--seal-on-fill)',
    borderColor: 'var(--seal-rim)',
  },
  received: {
    background: 'var(--received)',
    color: 'var(--ink-inverse)',
    borderColor: 'transparent',
  },
  due: {
    background: 'var(--due-soft)',
    color: 'var(--due)',
    borderColor: 'var(--due)',
  },
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', fullWidth = false, className = '', style, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`ds-tap inline-flex items-center justify-center gap-2 border px-4 py-2.5 text-sm font-semibold transition-transform active:scale-[0.97] disabled:opacity-50 ${fullWidth ? 'w-full' : ''} ${className}`}
      style={{
        borderRadius: 'var(--radius-pill)',
        ...variantStyle[variant],
        ...style,
      }}
      {...rest}
    />
  );
});

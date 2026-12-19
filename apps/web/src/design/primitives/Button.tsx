// OWNER: Tirth (apps/web). Button primitive (8px radius, zero shadow, outlined accent primary + sole dark fill).
import { forwardRef, type ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'seal' | 'received' | 'due';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

const variantStyle: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    background: 'transparent',
    color: 'var(--accent-text)',
    borderColor: 'var(--accent-border)',
  },
  outline: {
    background: 'transparent',
    color: 'var(--text)',
    borderColor: 'var(--outline-strong)',
  },
  ghost: {
    background: 'var(--wash)',
    color: 'var(--text)',
    borderColor: 'var(--hairline)',
  },
  seal: {
    background: 'var(--dark-fill)',
    color: 'var(--dark-on-fill)',
    borderColor: 'transparent',
  },
  received: {
    background: 'transparent',
    color: 'var(--received)',
    borderColor: 'var(--received)',
  },
  due: {
    background: 'transparent',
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
      className={`ds-tap inline-flex items-center justify-center gap-2 border px-4 py-2.5 text-sm font-medium transition-transform active:scale-[0.98] disabled:opacity-50 ${fullWidth ? 'w-full' : ''} ${className}`}
      style={{
        borderRadius: 'var(--radius-btn)',
        boxShadow: 'none',
        ...variantStyle[variant],
        ...style,
      }}
      {...rest}
    />
  );
});

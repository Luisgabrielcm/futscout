import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'selection' | 'danger' | 'ghost'
export type ButtonSize = 'normal' | 'compact' | 'emphasis'

/** Also usable by semantic links without changing their routing or event handlers. */
export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'normal', extra = '') {
  return `uiButton dsButton dsButton-${variant} dsButton-${size} ${extra}`.trim()
}

/** Native semantics, refs and form behaviour are retained; busy buttons cannot submit twice. */
export default function UiButton({ variant = 'secondary', size = 'normal', loading = false,
  className = '', disabled, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant; size?: ButtonSize; loading?: boolean
  }) {
  return <button {...props} className={buttonClass(variant, size, className)}
    disabled={disabled || loading} aria-busy={loading || undefined}>
    <span className="dsButtonContent">{children}</span>
    {loading && <span className="dsButtonSpinner" aria-hidden="true" />}
  </button>
}

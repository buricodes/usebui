import type { ButtonHTMLAttributes } from 'react'

import { BUTTON_BASE, BUTTON_VARIANTS } from './styles'
import type { ButtonVariant } from './styles'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant: ButtonVariant }

export function Button({ variant, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${className ?? ''}`}
      {...rest}
    />
  )
}

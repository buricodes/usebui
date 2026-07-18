import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'

const BLUR_RECHECK_DELAY_MS = 50

type UserInputProps = {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  onCancel: () => void
  focusToken: number
  focusGuardUntil: number
}

function isEditableElsewhere(element: Element | null): boolean {
  if (!element || element === document.body) return false
  if (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT'
  ) {
    return true
  }
  return (element as HTMLElement).isContentEditable
}

export function UserInput({
  value,
  onChange,
  onSubmit,
  onCancel,
  focusToken,
  focusGuardUntil,
}: UserInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const focusGuardUntilRef = useRef(focusGuardUntil)

  useEffect(() => {
    focusGuardUntilRef.current = focusGuardUntil
  }, [focusGuardUntil])

  useEffect(() => {
    inputRef.current?.focus()
  }, [focusToken])

  function handleBlur() {
    window.setTimeout(() => {
      if (Date.now() > focusGuardUntilRef.current) return
      if (!isEditableElsewhere(document.activeElement)) inputRef.current?.focus()
    }, BLUR_RECHECK_DELAY_MS)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    event.stopPropagation()
    if (event.key === 'Enter') {
      const trimmed = value.trim()
      if (trimmed) onSubmit(trimmed)
    } else if (event.key === 'Escape') {
      onCancel()
    }
  }

  return (
    <input
      ref={inputRef}
      type="text"
      className="bui-bubble bui-bubble--user bui-bubble--input"
      placeholder="Ask Bui anything…"
      aria-label="Ask Bui a question"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={handleKeyDown}
      onKeyUp={(event) => event.stopPropagation()}
      onBlur={handleBlur}
    />
  )
}

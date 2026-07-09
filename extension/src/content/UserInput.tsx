import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'

type UserInputProps = {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  onCancel: () => void
}

export function UserInput({ value, onChange, onSubmit, onCancel }: UserInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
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
    />
  )
}

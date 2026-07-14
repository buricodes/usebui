import { useCallback, useEffect, useRef, useState } from 'react'

import { isInsideBuiUI } from '@/lib/buiHost'
import { requestTextCorrection } from '@/services/aiProviders/requestTextCorrection'
import type { Rect } from '@/services/domSelection'
import { fillElementValue } from '@/services/elementFiller'

const PAUSE_DELAY_MS = 1800
const MIN_TEXT_LENGTH = 4

type Suggestion = { correctedText: string; rect: Rect }

function getEditableRoot(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null
  if (target.tagName === 'TEXTAREA') return target
  if (!target.isContentEditable) return null

  let node = target
  while (node.parentElement?.isContentEditable) node = node.parentElement
  return node
}

function getFieldText(field: HTMLElement): string {
  return field instanceof HTMLTextAreaElement ? field.value : (field.textContent ?? '')
}

export function useAutocorrect() {
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const activeFieldRef = useRef<HTMLElement | null>(null)
  const lastCheckedTextRef = useRef('')
  const debounceRef = useRef<number | null>(null)
  const requestIdRef = useRef(0)

  const dismissSuggestion = useCallback(() => setSuggestion(null), [])

  const acceptSuggestion = useCallback(() => {
    const field = activeFieldRef.current
    setSuggestion((current) => {
      if (current && field) {
        fillElementValue(field, current.correctedText)
        lastCheckedTextRef.current = current.correctedText
      }
      return null
    })
  }, [])

  useEffect(() => {
    function clearDebounce() {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current)
        debounceRef.current = null
      }
    }

    async function checkField(field: HTMLElement) {
      const text = getFieldText(field).trim()
      if (text.length < MIN_TEXT_LENGTH || text === lastCheckedTextRef.current) return

      lastCheckedTextRef.current = text
      const requestId = ++requestIdRef.current
      const correction = await requestTextCorrection(text)
      if (requestIdRef.current !== requestId || activeFieldRef.current !== field || !correction) {
        return
      }

      const rect = field.getBoundingClientRect()
      setSuggestion({
        correctedText: correction,
        rect: { left: rect.left, top: rect.bottom, width: rect.width, height: 0 },
      })
    }

    function handleFocusIn(event: FocusEvent) {
      if (isInsideBuiUI(event.target)) return
      const field = getEditableRoot(event.target)
      activeFieldRef.current = field
      lastCheckedTextRef.current = field ? getFieldText(field).trim() : ''
    }

    function handleFocusOut(event: FocusEvent) {
      if (getEditableRoot(event.target) !== activeFieldRef.current) return
      activeFieldRef.current = null
      clearDebounce()
      setSuggestion(null)
    }

    function handleInput(event: Event) {
      const field = getEditableRoot(event.target)
      if (!field || field !== activeFieldRef.current) return

      setSuggestion(null)
      clearDebounce()
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null
        checkField(field)
      }, PAUSE_DELAY_MS)
    }

    document.addEventListener('focusin', handleFocusIn, true)
    document.addEventListener('focusout', handleFocusOut, true)
    document.addEventListener('input', handleInput, true)

    return () => {
      document.removeEventListener('focusin', handleFocusIn, true)
      document.removeEventListener('focusout', handleFocusOut, true)
      document.removeEventListener('input', handleInput, true)
      clearDebounce()
    }
  }, [])

  return { suggestion, acceptSuggestion, dismissSuggestion }
}

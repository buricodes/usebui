import { useSyncExternalStore } from 'react'

import type { BackendError } from '@/lib/backendError'
import { track } from '@/services/analytics/track'

export type ErrorNotice = {
  id: string
  error: BackendError
  unspokenText?: string
}

let current: ErrorNotice | null = null
const listeners = new Set<() => void>()

function publish(next: ErrorNotice | null) {
  current = next
  listeners.forEach((listener) => listener())
}

function isSameProblem(a: BackendError, b: BackendError): boolean {
  return a.reason === b.reason && a.provider === b.provider
}

function isErrorLine(text: string, error: BackendError): boolean {
  const line = text.trim()
  return line === error.message || line === current?.error.message
}

export function showErrorNotice(error: BackendError, spokenText?: string) {
  if (error.reason === 'cancelled') return
  const unspokenText = spokenText && !isErrorLine(spokenText, error) ? spokenText : undefined
  if (current && isSameProblem(current.error, error)) {
    if (unspokenText !== undefined) publish({ ...current, unspokenText })
    return
  }
  publish({ id: crypto.randomUUID(), error, unspokenText })
  track('error_shown', {
    reason: error.reason,
    retryable: error.retryable,
    provider: error.provider ?? '',
  })
}

export function dismissErrorNotice(id?: string) {
  if (!current || (id && current.id !== id)) return
  publish(null)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useErrorNotice(): ErrorNotice | null {
  return useSyncExternalStore(subscribe, () => current)
}

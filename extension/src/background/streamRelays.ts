import { errorFromCaught } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'

type Relay = { tabId: number; controller: AbortController }

export function streamRelays() {
  const active = new Map<string, Relay>()

  function abort(id: string) {
    active.get(id)?.controller.abort()
    active.delete(id)
  }

  function abortTab(tabId: number) {
    for (const [id, relay] of active) if (relay.tabId === tabId) abort(id)
  }

  function run(
    id: string,
    tabId: number,
    stream: (signal: AbortSignal) => Promise<void>,
    onError: (error: BackendError) => void,
  ) {
    abort(id)
    const controller = new AbortController()
    active.set(id, { tabId, controller })
    stream(controller.signal)
      .catch((error) => {
        if (!controller.signal.aborted) onError(errorFromCaught('internal', error))
      })
      .finally(() => {
        if (active.get(id)?.controller === controller) active.delete(id)
      })
  }

  return { abort, abortTab, run }
}

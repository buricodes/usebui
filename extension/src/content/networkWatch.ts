import { PAGE_REQUEST_EVENT, requestSignal } from '@/const/pageRequests'
import type { PageRequestPhase } from '@/const/pageRequests'

let nextId = 0

function signal(phase: PageRequestPhase, id: number) {
  window.dispatchEvent(new CustomEvent(PAGE_REQUEST_EVENT, { detail: requestSignal(phase, id) }))
}

function track<T>(run: () => Promise<T>): Promise<T> {
  const id = ++nextId
  signal('start', id)
  const pending = run()
  pending.then(
    () => signal('end', id),
    () => signal('end', id),
  )
  return pending
}

function watchFetch() {
  const original = window.fetch
  if (typeof original !== 'function') return
  window.fetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    if (init?.keepalive) return original.call(this, input, init)
    return track(() => original.call(this, input, init))
  } as typeof window.fetch
}

function watchXhr() {
  const send = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, body) {
    const id = ++nextId
    signal('start', id)
    this.addEventListener('loadend', () => signal('end', id), { once: true })
    return send.call(this, body)
  }
}

watchFetch()
watchXhr()

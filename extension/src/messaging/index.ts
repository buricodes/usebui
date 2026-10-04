import type { AnyRequest, MessageType, RequestOf, ResponseOf } from './messageMap'

export type { AnyRequest, MessageMap, MessageType, RequestOf, ResponseOf } from './messageMap'

type Reply<M extends AnyRequest> = ResponseOf<M['type']> | undefined

export function sendMessage<M extends AnyRequest>(message: M): Promise<Reply<M>> {
  return chrome.runtime.sendMessage(message)
}

export function trySend<M extends AnyRequest>(message: M): Promise<Reply<M>> {
  return sendMessage(message).catch(() => undefined)
}

export function notify(message: AnyRequest): void {
  chrome.runtime.sendMessage(message).catch(() => undefined)
}

export function sendToTab<M extends AnyRequest>(tabId: number, message: M): Promise<Reply<M>> {
  return chrome.tabs.sendMessage(tabId, message)
}

export function notifyTab(tabId: number, message: AnyRequest): void {
  chrome.tabs.sendMessage(tabId, message).catch(() => undefined)
}

type Handler<K extends MessageType> = (
  message: RequestOf<K>,
  sender: chrome.runtime.MessageSender,
) => ResponseOf<K> | Promise<ResponseOf<K>> | undefined

function isMessageOf<K extends MessageType>(message: unknown, type: K): message is RequestOf<K> {
  return (
    typeof message === 'object' && message !== null && 'type' in message && message.type === type
  )
}

export function listen<K extends MessageType>(type: K, handle: Handler<K>): () => void {
  const listener = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => {
    if (!isMessageOf(message, type)) return undefined
    let reply: ReturnType<Handler<K>>
    try {
      reply = handle(message, sender)
    } catch {
      sendResponse(undefined)
      return undefined
    }
    if (reply === undefined) return undefined
    if (reply instanceof Promise) {
      reply.then(sendResponse, () => sendResponse(undefined))
      return true
    }
    sendResponse(reply)
    return undefined
  }
  chrome.runtime.onMessage.addListener(listener)
  return () => chrome.runtime.onMessage.removeListener(listener)
}

export function listenFromTab<K extends MessageType>(
  type: K,
  handle: (
    message: RequestOf<K>,
    tabId: number,
  ) => ResponseOf<K> | Promise<ResponseOf<K>> | undefined,
): () => void {
  return listen(type, (message, sender) => {
    const tabId = sender.tab?.id
    return tabId === undefined ? undefined : handle(message, tabId)
  })
}

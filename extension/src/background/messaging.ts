type Message = { type: string }

type Handler<M> = (message: M, sender: chrome.runtime.MessageSender) => Promise<unknown> | void

export function onMessage<M extends Message>(type: M['type'], handle: Handler<M>) {
  chrome.runtime.onMessage.addListener((message: M, sender, sendResponse) => {
    if (message?.type !== type) return undefined
    const reply = handle(message, sender)
    if (!reply) return undefined
    reply.then(sendResponse)
    return true
  })
}

export function onTabMessage<M extends Message>(
  type: M['type'],
  handle: (message: M, tabId: number) => Promise<unknown>,
) {
  onMessage<M>(type, (message, sender) => {
    const tabId = sender.tab?.id
    return tabId === undefined ? undefined : handle(message, tabId)
  })
}

const BUI_PREFIX = /^(?:hey\s+)?bui,?\s*/i

export function stripBuiPrefix(message: string): string {
  return message.trim().replace(BUI_PREFIX, '')
}

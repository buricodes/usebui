const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|ref$|ref_src$)/i
const BLOCKED_PATH =
  /log-?out|sign-?out|log-?off|delete|destroy|remove|unsubscribe|revoke|disconnect/i
const LOCAL_HOST = /(^localhost$|\.localhost$|\.local$|\.internal$|\.lan$|\.home\.arpa$|^[^.[]+$)/i
const PRIVATE_IPV4 =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/
const PRIVATE_IPV6 = /^\[(::1?|f[cd][0-9a-f]*:.*|fe[89ab][0-9a-f]*:.*|::ffff:.*)\]$/i
const BINARY_EXTENSION =
  /\.(pdf|zip|gz|tar|dmg|exe|png|jpe?g|gif|svg|webp|mp4|mp3|wav|csv|xlsx?|docx?)$/i

export function normalizeUrl(raw: string, base?: string): string | null {
  let url: URL
  try {
    url = new URL(raw, base)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  const isHashRoute = url.hash.startsWith('#/') || url.hash.startsWith('#!/')
  url.hash = isHashRoute ? url.hash : ''

  const params = Array.from(url.searchParams)
    .filter(([key]) => !TRACKING_PARAM.test(key))
    .sort(([a], [b]) => a.localeCompare(b))
  url.search = new URLSearchParams(params).toString()

  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1)
  }
  return url.toString()
}

const ID_SEGMENT = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27,}|(?=[a-z]*\d)[a-z0-9]{12,})$/i

export function urlTemplate(url: string): string | null {
  const parsed = new URL(url)
  let hasId = false
  const path = parsed.pathname
    .split('/')
    .map((segment) => {
      if (!ID_SEGMENT.test(segment)) return segment
      hasId = true
      return ':id'
    })
    .join('/')
  for (const [key, value] of parsed.searchParams) {
    if (!ID_SEGMENT.test(value)) continue
    hasId = true
    parsed.searchParams.set(key, ':id')
  }
  return hasId ? `${parsed.origin}${path}?${parsed.searchParams.toString()}${parsed.hash}` : null
}

export function isCrawlable(url: string, origin: string): boolean {
  const parsed = new URL(url)
  if (parsed.origin !== origin) return false
  if (BLOCKED_PATH.test(parsed.pathname)) return false
  return !BINARY_EXTENSION.test(parsed.pathname)
}

function hostnameOf(url: URL): string {
  return url.hostname.replace(/\.$/, '')
}

function isLocalHost(hostname: string): boolean {
  return LOCAL_HOST.test(hostname) || PRIVATE_IPV4.test(hostname) || PRIVATE_IPV6.test(hostname)
}

export function isSafeToRead(url: string, from?: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
  if (BLOCKED_PATH.test(parsed.pathname + parsed.search)) return false
  if (!isLocalHost(hostnameOf(parsed))) return true
  try {
    return from !== undefined && hostnameOf(new URL(from)) === hostnameOf(parsed)
  } catch {
    return false
  }
}

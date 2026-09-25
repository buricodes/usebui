import type { PageSnapshot } from '@/types/discovery'

export function shortTitle(title: string): string {
  return title.split(/\s[|–-]\s/)[0] ?? title
}

export function pageName(page: PageSnapshot): string {
  if (/^\/(home|index)?\/?$/i.test(new URL(page.url).pathname)) return 'Home'
  return page.location?.at(-1) ?? shortTitle(page.title)
}

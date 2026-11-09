import { LOCAL_STORAGE_KEYS } from '@/const/storage'
import type { SiteRecipe } from '@/types/api/models.generated'

export type StoredRecipe = SiteRecipe & { savedAt: number; failures: number }
type RecipeBook = Record<string, StoredRecipe[]>

const RECIPES_KEY = LOCAL_STORAGE_KEYS.siteRecipes
const MAX_RECIPES_PER_SITE = 20
const MAX_SITES = 100
const MAX_RECIPES_SENT = 5
const MAX_FAILURES = 2

function sameTask(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

export function withRecipe(list: StoredRecipe[], recipe: SiteRecipe, now: number): StoredRecipe[] {
  const rest = list.filter((kept) => !sameTask(kept.task, recipe.task))
  const fresh = { task: recipe.task, steps: recipe.steps, savedAt: now, failures: 0 }
  return [fresh, ...rest].slice(0, MAX_RECIPES_PER_SITE)
}

export function afterUse(list: StoredRecipe[], task: string, worked: boolean): StoredRecipe[] {
  return list.flatMap((kept) => {
    if (!sameTask(kept.task, task)) return [kept]
    if (worked) return [{ ...kept, failures: 0 }]
    const failures = kept.failures + 1
    return failures >= MAX_FAILURES ? [] : [{ ...kept, failures }]
  })
}

export function recipesToSend(list: StoredRecipe[]): SiteRecipe[] {
  return list.slice(0, MAX_RECIPES_SENT).map(({ task, steps }) => ({ task, steps }))
}

function isRecipe(value: unknown): value is StoredRecipe {
  const recipe = value as StoredRecipe
  return (
    typeof recipe?.task === 'string' &&
    Array.isArray(recipe.steps) &&
    recipe.steps.every((step) => typeof step === 'string') &&
    typeof recipe.savedAt === 'number' &&
    typeof recipe.failures === 'number'
  )
}

async function readBook(): Promise<RecipeBook> {
  const stored = await chrome.storage.local.get(RECIPES_KEY).catch(() => ({}))
  const book = (stored as Record<string, unknown>)[RECIPES_KEY]
  if (!book || typeof book !== 'object') return {}
  return Object.fromEntries(
    Object.entries(book as Record<string, unknown>).map(([host, list]) => [
      host,
      Array.isArray(list) ? list.filter(isRecipe) : [],
    ]),
  )
}

function newestSites(book: RecipeBook): RecipeBook {
  const newest = (list: StoredRecipe[]) => Math.max(0, ...list.map((recipe) => recipe.savedAt))
  const sites = Object.entries(book).filter(([, list]) => list.length > 0)
  sites.sort(([, a], [, b]) => newest(b) - newest(a))
  return Object.fromEntries(sites.slice(0, MAX_SITES))
}

export async function loadSiteRecipes(host: string): Promise<StoredRecipe[]> {
  return (await readBook())[host] ?? []
}

export async function updateSiteRecipes(
  host: string,
  change: (list: StoredRecipe[]) => StoredRecipe[],
): Promise<void> {
  const book = await readBook()
  book[host] = change(book[host] ?? [])
  await chrome.storage.local.set({ [RECIPES_KEY]: newestSites(book) }).catch(() => undefined)
}

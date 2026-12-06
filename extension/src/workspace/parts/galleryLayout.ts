export type Mosaic = { grid: string; tiles: string[] }

const MOSAICS: Record<number, Mosaic> = {
  2: { grid: 'grid-cols-2 grid-rows-1', tiles: ['', ''] },
  3: { grid: 'grid-cols-[2fr_1fr] grid-rows-2', tiles: ['row-span-2', '', ''] },
  4: {
    grid: 'grid-cols-[2fr_1fr_1fr] grid-rows-2',
    tiles: ['row-span-2', 'col-span-2', '', ''],
  },
  5: { grid: 'grid-cols-[2fr_1fr_1fr] grid-rows-2', tiles: ['row-span-2', '', '', '', ''] },
}

const MOST_TILES = 5

export function mosaicFor(count: number): Mosaic | null {
  return MOSAICS[Math.min(count, MOST_TILES)] ?? null
}

export function hiddenCount(count: number): number {
  return Math.max(0, count - MOST_TILES)
}

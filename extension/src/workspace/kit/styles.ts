import { TEXT_TONES, TEXT_VARIANTS } from './tokens'
import type { TextTone, TextVariant } from './tokens'

export const BUTTON_BASE =
  'cursor-pointer border-none disabled:cursor-default disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60'

export const BUTTON_VARIANTS = {
  icon: 'grid h-7 w-7 place-items-center rounded-md bg-transparent text-white/50 hover:bg-white/8 hover:text-white/90',
  ghost:
    'rounded-md bg-transparent px-2 py-1 text-[11.5px] leading-none font-medium text-white/50 hover:bg-white/8 hover:text-white/90',
  primary:
    'w-fit rounded-full bg-white px-4 py-2 text-[12.5px] leading-none font-medium text-[#1a1a1a] hover:bg-white/90',
  outline:
    'w-fit rounded-full border border-solid border-white/14 bg-transparent px-3.5 py-2 text-[12px] leading-none font-medium text-white/75 hover:bg-white/8 hover:text-white',
  chip: 'rounded-full border border-solid border-white/16 bg-white/7 px-[13px] py-2 text-[12.5px] leading-none font-medium text-white/80 hover:bg-white/12 hover:text-white',
  section:
    'flex w-full items-center gap-2 rounded-md bg-transparent px-2 py-1 text-left hover:bg-white/6',
  row: 'flex w-full items-center gap-[9px] rounded-[9px] bg-transparent px-2 py-[7px] text-left hover:bg-white/6',
  option:
    'flex items-center gap-3 rounded-lg bg-transparent px-0 py-2 text-left text-[13px] leading-[1.4] text-white/86 hover:text-white',
  badge:
    'rounded-full bg-black/65 px-2.5 py-1.5 text-[12px] leading-none font-medium text-white backdrop-blur-sm hover:bg-black/80',
  light: 'h-3 w-3 rounded-full p-0',
  bare: '',
}

export type ButtonVariant = keyof typeof BUTTON_VARIANTS

const CHIP_TONES = {
  accent: 'bg-[#FF9061]/14 text-[#FFB38A]',
  onAccent: 'bg-black/14',
  quiet: 'bg-white/10 text-white/70',
}

export type ChipTone = keyof typeof CHIP_TONES

const CHIP_SHAPE =
  'inline-flex w-fit items-center gap-1 rounded-full px-[9px] py-[5px] text-[11px] leading-none font-medium'

export function chipClass(tone: ChipTone): string {
  return `${CHIP_SHAPE} ${CHIP_TONES[tone]}`
}

export function textClass(variant: TextVariant, tone: TextTone = 'inherit'): string {
  return `${TEXT_VARIANTS[variant]} ${TEXT_TONES[tone]}`
}

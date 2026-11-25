export const TEXT_VARIANTS = {
  display: 'text-[38px] leading-none font-normal tracking-[-.01em]',
  heading: 'text-[24px] leading-[1.2] font-semibold tracking-[-.01em]',
  title: 'text-[16px] leading-[1.3] font-semibold tracking-[-.005em]',
  lead: 'text-[15px] leading-[1.5] font-normal',
  subtitle: 'text-[14px] leading-[1.35] font-semibold',
  emphasis: 'text-[13px] leading-[1.4] font-medium',
  body: 'text-[13px] leading-[1.5] font-normal',
  figure: 'text-[13px] leading-none font-medium',
  small: 'text-[12.5px] leading-[1.4] font-normal',
  smallEmphasis: 'text-[12.5px] leading-[1.25] font-medium',
  meta: 'text-[11.5px] leading-[1.4] font-normal',
  label: 'text-[11px] leading-[1.3] font-medium tracking-[.08em] uppercase',
  tiny: 'text-[10.5px] leading-none font-normal tracking-[.06em] uppercase',
}

export type TextVariant = keyof typeof TEXT_VARIANTS

export const TEXT_TONES = {
  strong: 'text-white',
  body: 'text-white/86',
  soft: 'text-white/72',
  muted: 'text-white/50',
  faint: 'text-white/40',
  ink: 'text-[#1a1a1a]',
  inherit: '',
}

export type TextTone = keyof typeof TEXT_TONES

export const SVG_TEXT = {
  axis: 'fill-white/42 text-[11px]',
  axisTitle: 'fill-white/55 text-[11px]',
  endLabel: 'fill-white/70 text-[11px]',
  value: 'text-[10.5px] font-medium',
}

export const INK = '#1a1a1a'
export const PANEL_SURFACE = '#121415'

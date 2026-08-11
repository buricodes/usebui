import type { CSSProperties } from 'react'

type HighlightProps = {
  rect: { left: number; top: number; width: number; height: number }
  color: string
}

export function Highlight({ rect, color }: HighlightProps) {
  const style = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    '--bui-highlight-color': color,
    '--bui-highlight-shadow-rest': `color-mix(in srgb, ${color} 25%, transparent)`,
    '--bui-highlight-shadow-peak': `color-mix(in srgb, ${color} 8%, transparent)`,
  } as CSSProperties

  return <div className="bui-highlight" style={style} />
}

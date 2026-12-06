import type { CSSProperties } from 'react'

type ClickRippleProps = {
  x: number
  y: number
  color: string
}

export function ClickRipple({ x, y, color }: ClickRippleProps) {
  const style = { left: x, top: y, '--bui-ripple-color': color } as CSSProperties

  return <div className="bui-click-ripple" style={style} />
}

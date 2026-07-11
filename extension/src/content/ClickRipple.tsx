type ClickRippleProps = {
  x: number
  y: number
}

export function ClickRipple({ x, y }: ClickRippleProps) {
  return <div className="bui-click-ripple" style={{ left: x, top: y }} />
}

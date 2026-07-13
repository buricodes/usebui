type MarqueeBoxProps = {
  left: number
  top: number
  width: number
  height: number
}

export function MarqueeBox({ left, top, width, height }: MarqueeBoxProps) {
  return (
    <div
      className="bui-marquee-box"
      style={{ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }}
    />
  )
}

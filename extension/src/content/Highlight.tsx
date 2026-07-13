type HighlightProps = {
  rect: { left: number; top: number; width: number; height: number }
}

export function Highlight({ rect }: HighlightProps) {
  return (
    <div
      className="bui-highlight"
      style={{
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      }}
    />
  )
}

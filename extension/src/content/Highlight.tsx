type HighlightProps = {
  rect: DOMRect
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

type AIOutputProps = {
  text: string
}

export function AIOutput({ text }: AIOutputProps) {
  return <div className="bui-bubble bui-bubble--ai">{text}</div>
}

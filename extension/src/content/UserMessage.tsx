type UserMessageProps = {
  text: string
}

export function UserMessage({ text }: UserMessageProps) {
  return <div className="bui-bubble bui-bubble--user">{text}</div>
}

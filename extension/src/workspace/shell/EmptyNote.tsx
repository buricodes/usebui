import { Text } from '../kit'

export function EmptyNote({ children }: { children: string }) {
  return (
    <Text variant="small" tone="faint" className="px-2 py-[7px]">
      {children}
    </Text>
  )
}

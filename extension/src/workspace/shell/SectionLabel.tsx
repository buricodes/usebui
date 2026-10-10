import { Text } from '../kit'

export function SectionLabel({ label }: { label: string }) {
  return (
    <div className="px-2 pb-1.5">
      <Text variant="label" tone="faint">
        {label}
      </Text>
    </div>
  )
}

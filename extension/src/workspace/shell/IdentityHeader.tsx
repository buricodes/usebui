import type { SignedInProfile } from '@/services/auth/protocol'

import { Text } from '../kit'
import { Avatar } from './Avatar'

type IdentityHeaderProps = {
  profile: SignedInProfile | null
  context: string
}

export function IdentityHeader({ profile, context }: IdentityHeaderProps) {
  const name = profile?.name ?? 'Bui'
  return (
    <div className="flex items-center gap-2.5 px-1">
      <Avatar name={name} colour="#F5D33F" size={28} imageUrl={profile?.imageUrl} />
      <div className="flex min-w-0 flex-col gap-[3px]">
        <Text variant="emphasis" tone="strong" className="truncate">
          {name}
        </Text>
        <Text variant="meta" tone="muted" className="truncate">
          {context}
        </Text>
      </div>
    </div>
  )
}

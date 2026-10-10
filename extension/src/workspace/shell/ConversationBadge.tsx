import { useState } from 'react'

import { INK, Text } from '../kit'

type ConversationBadgeProps = { host: string; icon?: string; tint: string }

export function ConversationBadge({ host, icon, tint }: ConversationBadgeProps) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      className="grid h-6 w-6 flex-none place-items-center overflow-hidden rounded-full"
      style={{ background: tint, color: INK }}
    >
      {icon && !failed ? (
        <img
          src={icon}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-3.5 w-3.5 object-contain"
        />
      ) : (
        <Text variant="smallEmphasis" tone="ink">
          {(host.charAt(0) || '?').toUpperCase()}
        </Text>
      )}
    </span>
  )
}

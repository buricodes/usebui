import type { OverlayIdentity } from '@/types/workspace'

type IdentityHeaderProps = {
  identity: OverlayIdentity
}

export function IdentityHeader({ identity }: IdentityHeaderProps) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-[#F5D33F] text-[12px] font-medium text-[#1a1a1a]">
        {identity.initial}
      </span>
      <div className="flex min-w-0 flex-col gap-[3px]">
        <span className="text-[13px] leading-none font-medium">{identity.name}</span>
        <span className="overflow-hidden text-[11.5px] leading-none font-normal text-ellipsis whitespace-nowrap text-white/50">
          {identity.context}
        </span>
      </div>
    </div>
  )
}

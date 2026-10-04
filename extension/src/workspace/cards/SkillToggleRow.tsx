import type { SkillItem } from '@/types/workspace'

import { ToggleSwitch } from './ToggleSwitch'

type SkillToggleRowProps = {
  item: SkillItem
}

export function SkillToggleRow({ item }: SkillToggleRowProps) {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <span className="flex-1 text-[12.5px] leading-[1.3] font-normal text-white/72">
        {item.name}
      </span>
      <ToggleSwitch enabled={item.enabled} />
    </div>
  )
}

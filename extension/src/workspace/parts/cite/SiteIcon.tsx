import { useState } from 'react'

type SiteIconProps = { icon?: string; site: string; size: number }

export function SiteIcon({ icon, site, size }: SiteIconProps) {
  const [failed, setFailed] = useState(false)
  const box = { width: size, height: size }
  if (!icon || failed) {
    return (
      <span
        aria-hidden
        style={{ ...box, fontSize: size * 0.62 }}
        className="flex flex-none items-center justify-center rounded-[3px] bg-white/18 leading-none font-medium text-white/80 uppercase"
      >
        {site.charAt(0)}
      </span>
    )
  }
  return (
    <img
      src={icon}
      alt=""
      style={box}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="flex-none rounded-[3px] object-contain"
    />
  )
}

import { useState } from 'react'

type PanelImageProps = {
  src: string
  alt: string
  className: string
}

export function PanelImage({ src, alt, className }: PanelImageProps) {
  const [failed, setFailed] = useState(false)
  if (failed) return null

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`bg-white/6 object-cover ${className}`}
    />
  )
}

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

type BlendedImageProps = { src: string; alt: string; className?: string; fit: 'cover' | 'contain' }

export function BlendedImage({ src, alt, className, fit }: BlendedImageProps) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <span className={`relative block overflow-hidden bg-white/6 ${className ?? ''}`}>
      <img
        src={src}
        alt=""
        aria-hidden
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full scale-125 object-cover opacity-90 blur-2xl"
      />
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`relative h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
      />
    </span>
  )
}

import { useState } from 'react'

import type { PanelImage as PanelImageData } from '@/types/api/models.generated'

import { Button, Text } from '../kit'
import { hiddenCount, mosaicFor } from './galleryLayout'
import type { Mosaic } from './galleryLayout'
import { PanelImage } from './PanelImage'
import type { PartViewProps } from './panelPart'

type TileProps = { image: PanelImageData; className?: string }

function Tile({ image, className }: TileProps) {
  const picture = (
    <PanelImage
      src={image.src}
      alt={image.caption ?? ''}
      className={`h-full w-full ${className ?? ''}`}
    />
  )
  if (!image.url) return picture
  return (
    <a
      href={image.url}
      target="_blank"
      rel="noreferrer"
      title={image.caption}
      className="block h-full"
    >
      {picture}
    </a>
  )
}

function Caption({ text }: { text?: string }) {
  if (!text) return null
  return (
    <Text as="figcaption" variant="meta" tone="faint">
      {text}
    </Text>
  )
}

type MosaicProps = { images: PanelImageData[]; mosaic: Mosaic; onExpand: () => void }

function MosaicView({ images, mosaic, onExpand }: MosaicProps) {
  const hidden = hiddenCount(images.length)
  const last = mosaic.tiles.length - 1
  return (
    <div className={`grid h-[320px] gap-0.5 overflow-hidden rounded-2xl ${mosaic.grid}`}>
      {mosaic.tiles.map((tile, index) => {
        const image = images[index]
        if (!image) return null
        return (
          <div key={`${index}-${image.src}`} className={`relative min-h-0 ${tile}`}>
            <Tile image={image} />
            {index === last && hidden > 0 && (
              <Button variant="badge" className="absolute right-2.5 bottom-2.5" onClick={onExpand}>
                +{hidden}
              </Button>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Grid({ images }: { images: PanelImageData[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
      {images.map((image, index) => (
        <figure key={`${index}-${image.src}`} className="m-0 flex flex-col gap-1.5">
          <div className="aspect-[4/3]">
            <Tile image={image} className="rounded-xl" />
          </div>
          <Caption text={image.caption} />
        </figure>
      ))}
    </div>
  )
}

export function GalleryView({ part }: PartViewProps<'gallery'>) {
  const [expanded, setExpanded] = useState(false)
  const mosaic = mosaicFor(part.images.length)
  const [first] = part.images
  if (expanded) {
    return <Grid images={part.images} />
  }
  if (mosaic) {
    return <MosaicView images={part.images} mosaic={mosaic} onExpand={() => setExpanded(true)} />
  }
  if (!first) return null
  return (
    <figure className="m-0 flex flex-col gap-1.5">
      <Tile image={first} className="max-h-[360px] rounded-2xl" />
      <Caption text={first.caption} />
    </figure>
  )
}

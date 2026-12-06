import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { PanelImage as PanelImageData } from '@/types/api/models.generated'

import { Button, Text } from '../kit'
import { hiddenCount, mosaicFor } from './galleryLayout'
import type { Mosaic } from './galleryLayout'
import { BlendedImage } from './PanelImage'
import { OpenPageIcon } from './imageIcons'
import { ImageViewer } from './ImageViewer'
import type { PartViewProps } from './panelPart'

type TileProps = { image: PanelImageData; className?: string; onOpen: () => void }

function Tile({ image, className, onOpen }: TileProps) {
  return (
    <span className={`group relative block h-full ${className ?? ''} overflow-hidden`}>
      <Button
        variant="bare"
        onClick={onOpen}
        aria-label={`Look at ${image.caption ?? 'this picture'}`}
        className="block h-full w-full cursor-zoom-in border-none bg-transparent p-0"
      >
        <BlendedImage
          src={image.src}
          alt={image.caption ?? ''}
          fit="cover"
          className="h-full w-full"
        />
      </Button>
      {image.url && (
        <a
          href={image.url}
          target="_blank"
          rel="noreferrer"
          title={image.caption}
          aria-label="Open its page"
          className="absolute right-2 bottom-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white/85 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 hover:text-white"
        >
          <OpenPageIcon />
        </a>
      )}
    </span>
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

type MosaicProps = {
  images: PanelImageData[]
  mosaic: Mosaic
  onExpand: () => void
  onOpen: (index: number) => void
}

function MosaicView({ images, mosaic, onExpand, onOpen }: MosaicProps) {
  const hidden = hiddenCount(images.length)
  const last = mosaic.tiles.length - 1
  return (
    <div className={`grid h-[320px] gap-0.5 overflow-hidden rounded-2xl ${mosaic.grid}`}>
      {mosaic.tiles.map((tile, index) => {
        const image = images[index]
        if (!image) return null
        return (
          <div key={`${index}-${image.src}`} className={`relative min-h-0 ${tile}`}>
            <Tile image={image} onOpen={() => onOpen(index)} />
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

function Grid({ images, onOpen }: { images: PanelImageData[]; onOpen: (index: number) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
      {images.map((image, index) => (
        <figure key={`${index}-${image.src}`} className="m-0 flex flex-col gap-1.5">
          <div className="aspect-[4/3]">
            <Tile image={image} className="rounded-xl" onOpen={() => onOpen(index)} />
          </div>
          <Caption text={image.caption} />
        </figure>
      ))}
    </div>
  )
}

type GalleryBodyProps = { part: PartViewProps<'gallery'>['part']; onOpen: (index: number) => void }

function GalleryBody({ part, onOpen }: GalleryBodyProps) {
  const [expanded, setExpanded] = useState(false)
  const mosaic = mosaicFor(part.images.length)
  const [first] = part.images
  if (expanded) return <Grid images={part.images} onOpen={onOpen} />
  if (mosaic) {
    return (
      <MosaicView
        images={part.images}
        mosaic={mosaic}
        onExpand={() => setExpanded(true)}
        onOpen={onOpen}
      />
    )
  }
  if (!first) return null
  return (
    <figure className="m-0 flex flex-col gap-1.5">
      <div className="h-[320px]">
        <Tile image={first} className="rounded-2xl" onOpen={() => onOpen(0)} />
      </div>
      <Caption text={first.caption} />
    </figure>
  )
}

type Opened = { index: number; box: HTMLElement | null }

export function GalleryView({ part }: PartViewProps<'gallery'>) {
  const [opened, setOpened] = useState<Opened | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const open = (index: number) =>
    setOpened({ index, box: anchor.current?.closest<HTMLElement>('[data-bui-box]') ?? null })
  const viewer = opened && (
    <ImageViewer images={part.images} start={opened.index} onClose={() => setOpened(null)} />
  )
  return (
    <div ref={anchor}>
      <GalleryBody part={part} onOpen={open} />
      {viewer && (opened.box ? createPortal(viewer, opened.box) : viewer)}
    </div>
  )
}

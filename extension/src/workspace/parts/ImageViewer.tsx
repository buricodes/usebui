import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject, WheelEvent } from 'react'

import type { PanelImage as PanelImageData } from '@/types/api/models.generated'

import { Button, Text } from '../kit'
import { OpenPageIcon, ShutIcon, StepIcon, ZoomIcon } from './imageIcons'
import { NO_ZOOM, panBy, stepIndex, toggleZoom, zoomBy } from './imageZoom'
import type { Zoom } from './imageZoom'

type ViewerProps = { images: PanelImageData[]; start: number; onClose: () => void }

const WHEEL_STEP = 1.15
const ROUND =
  'grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white/85 backdrop-blur hover:text-white'

function frameSize(frame: HTMLElement | null): [number, number] {
  return [frame?.clientWidth ?? 0, frame?.clientHeight ?? 0]
}

function viewerKeys(onClose: () => void, step: (by: number) => void) {
  return (event: KeyboardEvent) => {
    const moves: Record<string, () => void> = {
      Escape: onClose,
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
    }
    const move = moves[event.key]
    if (!move) return
    event.stopPropagation()
    event.preventDefault()
    move()
  }
}

function TopBar({ image, onClose }: { image: PanelImageData; onClose: () => void }) {
  return (
    <div className="absolute top-3 right-3 left-3 z-10 flex items-center justify-end gap-2">
      {image.url && (
        <a
          href={image.url}
          target="_blank"
          rel="noreferrer"
          className={ROUND}
          aria-label="Open its page"
        >
          <OpenPageIcon />
        </a>
      )}
      <Button variant="bare" onClick={onClose} className={ROUND} aria-label="Close">
        <ShutIcon />
      </Button>
    </div>
  )
}

function ZoomBar({ onZoom }: { onZoom: (factor: number) => void }) {
  return (
    <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-2">
      <Button
        variant="bare"
        onClick={() => onZoom(1 / 1.5)}
        className={ROUND}
        aria-label="Zoom out"
      >
        <ZoomIcon plus={false} />
      </Button>
      <Button variant="bare" onClick={() => onZoom(1.5)} className={ROUND} aria-label="Zoom in">
        <ZoomIcon plus />
      </Button>
    </div>
  )
}

function usePanning(
  zoom: Zoom,
  setZoom: (zoom: Zoom) => void,
  frame: RefObject<HTMLDivElement | null>,
) {
  const last = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  return {
    onPointerDown: (event: PointerEvent) => {
      last.current = { x: event.clientX, y: event.clientY, moved: false }
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerMove: (event: PointerEvent) => {
      const from = last.current
      if (!from || zoom.scale <= 1) return
      const [width, height] = frameSize(frame.current)
      setZoom(panBy(zoom, event.clientX - from.x, event.clientY - from.y, width, height))
      last.current = { x: event.clientX, y: event.clientY, moved: true }
    },
    onPointerUp: () => {
      if (last.current && !last.current.moved) setZoom(toggleZoom(zoom))
      last.current = null
    },
  }
}

export function ImageViewer({ images, start, onClose }: ViewerProps) {
  const [index, setIndex] = useState(start)
  const [zoom, setZoom] = useState<Zoom>(NO_ZOOM)
  const frame = useRef<HTMLDivElement>(null)
  const image = images[index] ?? images[0]
  const step = (by: number) => {
    setIndex(stepIndex(index, by, images.length))
    setZoom(NO_ZOOM)
  }
  const zoomTo = (factor: number) => setZoom(zoomBy(zoom, factor, ...frameSize(frame.current)))
  const panning = usePanning(zoom, setZoom, frame)
  useEffect(() => frame.current?.focus(), [])
  if (!image) return null
  return (
    <div
      ref={frame}
      tabIndex={-1}
      onKeyDown={viewerKeys(onClose, step)}
      onWheel={(event: WheelEvent) => zoomTo(event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP)}
      className="absolute inset-0 z-50 overflow-hidden bg-black outline-none"
    >
      <img
        src={image.src}
        alt=""
        aria-hidden
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-3xl"
      />
      <div
        {...panning}
        className={`absolute inset-12 ${zoom.scale > 1 ? 'cursor-grab' : 'cursor-zoom-in'}`}
      >
        <img
          src={image.src}
          alt={image.caption ?? ''}
          referrerPolicy="no-referrer"
          draggable={false}
          style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}
          className="h-full w-full object-contain transition-transform duration-150 select-none"
        />
      </div>
      <TopBar image={image} onClose={onClose} />
      {images.length > 1 && (
        <>
          <Button
            variant="bare"
            onClick={() => step(-1)}
            className={`${ROUND} absolute top-1/2 left-3 z-10 -translate-y-1/2`}
            aria-label="Previous picture"
          >
            <StepIcon forward={false} />
          </Button>
          <Button
            variant="bare"
            onClick={() => step(1)}
            className={`${ROUND} absolute top-1/2 right-3 z-10 -translate-y-1/2`}
            aria-label="Next picture"
          >
            <StepIcon forward />
          </Button>
        </>
      )}
      <ZoomBar onZoom={zoomTo} />
      {image.caption && (
        <Text
          variant="meta"
          tone="soft"
          className="absolute bottom-4 left-4 z-10 max-w-[40%] truncate"
        >
          {image.caption}
        </Text>
      )}
    </div>
  )
}

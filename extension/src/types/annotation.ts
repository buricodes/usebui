export type {
  Annotation,
  AnnotationEmphasis,
  AnnotationPrimitive,
  AnnotateStepEvent,
} from './api/models.generated'

export type LuminanceGrid = { cols: number; rows: number; values: number[] }

export type CaptureMetadata = {
  viewportWidth: number
  viewportHeight: number
  scrollX: number
  scrollY: number
  devicePixelRatio: number
  imageWidth: number
  imageHeight: number
  reused?: boolean
  luminance?: LuminanceGrid
}

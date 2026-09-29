export type AnnotationPrimitive =
  | 'box'
  | 'highlight'
  | 'underline'
  | 'arrow'
  | 'circle'
  | 'label'
  | 'strike'
  | 'bracket'
  | 'line'
  | 'curve'
  | 'marker'
  | 'text'

export type AnnotationEmphasis = 'primary' | 'secondary' | 'muted'

export type AnnotationBox = { x: number; y: number; w: number; h: number }

export type AnnotationPoint = { x: number; y: number }

export type Annotation = {
  id: string
  type: AnnotationPrimitive
  target: { box: AnnotationBox }
  text?: string
  points?: AnnotationPoint[]
  dashed?: boolean
  arrow?: boolean
  space?: 'frame' | 'relation' | 'freehand' | 'sketch'
  confidence?: 'high' | 'medium' | 'low'
  role?: 'construction' | 'backdrop'
  fill?: boolean
  tone?: number
  emphasis: AnnotationEmphasis
  cue: number
}

export type AnnotateStep = {
  index: number
  text: string
  annotations: Annotation[]
  keep?: boolean
  mime?: string
  b64?: string
}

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

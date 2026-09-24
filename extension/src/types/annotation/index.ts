export type AnnotationPrimitive =
  'box' | 'highlight' | 'underline' | 'arrow' | 'circle' | 'label' | 'strike' | 'bracket'

export type AnnotationEmphasis = 'primary' | 'secondary' | 'muted'

export type AnnotationBox = { x: number; y: number; w: number; h: number }

export type Annotation = {
  id: string
  type: AnnotationPrimitive
  target: { box: AnnotationBox }
  text?: string
  emphasis: AnnotationEmphasis
  cue: number
}

export type AnnotateStep = {
  index: number
  text: string
  annotations: Annotation[]
  mime?: string
  b64?: string
}

export type CaptureMetadata = {
  viewportWidth: number
  viewportHeight: number
  scrollX: number
  scrollY: number
  devicePixelRatio: number
  imageWidth: number
  imageHeight: number
  reused?: boolean
}

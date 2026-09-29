const NS = 'http://www.w3.org/2000/svg'
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

const INK_LIGHT = '#ec6a3d'
const INK_DARK = '#ff8a5c'
const INK = matchMedia('(prefers-color-scheme: dark)').matches ? INK_DARK : INK_LIGHT

export const HAND_FONT_FAMILY = 'Bui Hand'

export const PEN_EASE: [number, number, number, number] = [0.45, 0.05, 0.55, 0.95]
const PEN_EASE_CSS = `cubic-bezier(${PEN_EASE.join(',')})`
const PEN_SPEED_PX_PER_S = 420
const PEN_MIN_MS = 420
const PEN_MAX_MS = 2600
const PEN_HEAD_MS = 200
const PEN_FLICK_MS = 170

export type AnnotatorCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export type AnnotatorTexture = 'marker' | 'pencil' | 'clean'

export interface AnnotatorAnchor {
  rect(): DOMRect | null
}

export type AnnotatorTarget = Element | AnnotatorAnchor

export function rectOf(target: AnnotatorTarget): DOMRect | null {
  return target instanceof Element ? target.getBoundingClientRect() : target.rect()
}

export interface AnnotatorOptions {
  colour?: string
  texture?: AnnotatorTexture
  zIndex?: number
}

interface StrokeOptions {
  width?: number
  texture?: AnnotatorTexture
  dur?: number
  delay?: number
  opacity?: number
  animate?: boolean
  cap?: 'butt' | 'round' | 'square'
  arrow?: boolean
  pen?: boolean
  ease?: string
  colour?: string
}

export type PenPoint = { x: number; y: number }

export type PenStroke = {
  g: SVGGElement
  points: PenPoint[]
  dur: number
  delay: number
  linear?: boolean
}

export interface OutlineOptions extends StrokeOptions {
  jitter?: number
  pad?: number
  radius?: number
}

export interface HighlightOptions extends StrokeOptions {
  pad?: number
}

export interface UnderlineOptions extends StrokeOptions {
  jitter?: number
  gap?: number
}

export interface ArrowOptions extends StrokeOptions {
  from?: AnnotatorCorner
  len?: number
}

export interface BurstOptions extends StrokeOptions {
  corner?: AnnotatorCorner
  bow?: number
  count?: number
  spread?: number
  gap?: number
  len?: number
  stagger?: number
}

export interface CornersOptions extends StrokeOptions {
  jitter?: number
  pad?: number
  arm?: number
  stagger?: number
}

export interface LoopOptions extends StrokeOptions {
  pad?: number
  turns?: number
}

export interface BracketOptions extends StrokeOptions {
  gap?: number
  depth?: number
}

export interface NoteOptions {
  text?: string
  fontSize?: number
  delay?: number
  charsPerSecond?: number
  width?: number
  colour?: string
  halo?: string
  avoid?: DOMRect[]
}

export interface WriteOptions {
  text?: string
  delay?: number
  charsPerSecond?: number
  colour?: string
  halo?: string
  tilt?: number
}

export interface PolylineOptions extends StrokeOptions {
  points: PenPoint[]
  smooth?: boolean
  dashed?: boolean
  jitter?: number
  fill?: boolean
}

type NotePlacement = { side: 'left' | 'right'; vertical: 'above' | 'below'; tilt: number }

const NOTE_PLACEMENTS: NotePlacement[] = [
  { side: 'right', vertical: 'above', tilt: -8 },
  { side: 'left', vertical: 'above', tilt: 7 },
  { side: 'right', vertical: 'below', tilt: -4 },
  { side: 'left', vertical: 'below', tilt: 5 },
]
const NOTE_GAP_X = 56
const NOTE_MARGIN = 8
const NOTE_TILT_JITTER = 3

export interface TooltipOptions {
  text?: string
  delay?: number
  offset?: number
  icon?: string
}

export interface RunOptions {
  text?: string
  underlineTarget?: Element | null
  corner?: AnnotatorCorner
  from?: AnnotatorCorner
}

interface AnnotatorTip extends HTMLDivElement {
  _dx: number
  _dy: number
}

export interface TrackedItem {
  target: AnnotatorTarget
  g: SVGGElement
  build: (g: SVGGElement, rect: DOMRect, first: boolean) => void
  w: number
  h: number
  first: boolean
  tips: AnnotatorTip[]
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag) as SVGElementTagNameMap[K]
  for (const key in attrs) el.setAttribute(key, String(attrs[key]))
  return el
}

const rnd = (n: number) => (Math.random() - 0.5) * n
const f = (n: number) => n.toFixed(1)

const DEFS = `
<filter id="anno-ink" x="-10%" y="-10%" width="120%" height="120%">
  <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="8" result="w"/>
  <feDisplacementMap in="SourceGraphic" in2="w" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="r"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="3" result="g"/>
  <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.3 0 0 0 0.78" result="ga"/>
  <feComposite in="r" in2="ga" operator="in"/>
</filter>

<filter id="anno-pencil" x="-12%" y="-12%" width="124%" height="124%">
  <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="11" result="w"/>
  <feDisplacementMap in="SourceGraphic" in2="w" scale="1.4" xChannelSelector="R" yChannelSelector="G" result="r"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="2" result="g"/>
  <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.55 0 0 0 0.55" result="ga"/>
  <feComposite in="r" in2="ga" operator="in"/>
</filter>
`

const FILTER_FOR: Record<AnnotatorTexture, string | null> = {
  clean: null,
  marker: 'anno-ink',
  pencil: 'anno-pencil',
}

function overlapArea(a: DOMRect, b: DOMRect): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

let dashCounter = 0
const UNDERLAY_EXTRA_PX = 4
const LABEL_NUDGE_STEPS = [0, 1.05, -1.05, 2.1, -2.1]
const FILL_OPACITY = 0.18
const BACKDROP_OPACITY = 0.92
const BACKDROP_FADE_MS = 350
const FILL_FADE_MS = 300
const UNDERLAY_OPACITY = 0.55

function smoothPath(pts: Array<{ x: number; y: number }>): string {
  let d = `M${f(pts[0]!.x)} ${f(pts[0]!.y)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2.x)} ${f(p2.y)}`
  }
  return d
}

function applyTexture(el: SVGElement, texture: AnnotatorTexture) {
  const filter = FILTER_FOR[texture]
  if (filter) el.setAttribute('filter', `url(#${filter})`)
}

function drawIn(
  path: SVGPathElement,
  { dur = 850, delay = 0, ease = 'cubic-bezier(.62,.04,.34,1)' } = {},
) {
  const L = path.getTotalLength() || 1
  path.style.strokeDasharray = String(L)
  path.style.strokeDashoffset = String(L)
  return path.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], {
    duration: REDUCED ? 1 : dur,
    delay: REDUCED ? 0 : delay,
    easing: ease,
    fill: 'forwards',
  }).finished
}

export class Annotator {
  colour: string
  texture: AnnotatorTexture
  host: HTMLDivElement
  shadow: ShadowRoot
  svg: SVGSVGElement
  defs: SVGDefsElement
  tipLayer: HTMLDivElement
  items: TrackedItem[] = []
  raf: number | null = null
  onPen: ((stroke: PenStroke) => void) | null = null
  penScale = 1
  underlay: string | null = null
  private onResize: () => void

  constructor({ colour = INK, texture = 'marker', zIndex = 2147483646 }: AnnotatorOptions = {}) {
    this.colour = colour
    this.texture = texture

    this.host = document.createElement('div')
    this.host.style.cssText = `position:fixed;inset:0;z-index:${zIndex};pointer-events:none`

    this.shadow = this.host.attachShadow({ mode: 'open' })

    const style = document.createElement('style')
    style.textContent = `
      :host { all: initial }
      svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible }
      .anno-tip {
        position:absolute; display:flex; align-items:center; gap:6px;
        font:16px/1.35 'Patrick Hand', -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
        padding:6px 10px; border-radius:9px; border:2px solid transparent; max-width:230px;
      }
      .anno-tip i { font-style:normal; opacity:.7 }
      .anno-tip::after {
        content:''; position:absolute; left:14px; top:100%;
        border:6px solid transparent; border-top-color:inherit;
      }
      .anno-note {
        position:absolute; white-space:nowrap; overflow:hidden; padding:4px 6px;
        transform-origin:left bottom;
        font:600 25px/1 '${HAND_FONT_FAMILY}', 'Caveat', 'Segoe Print', cursive;
      }
      .anno-note--lines span { display:block }
    `
    this.shadow.append(style)

    this.svg = svgEl('svg')
    this.defs = svgEl('defs')
    this.defs.innerHTML = DEFS
    this.svg.append(this.defs)
    this.shadow.append(this.svg)

    this.tipLayer = document.createElement('div')
    this.tipLayer.style.cssText = 'position:absolute;inset:0'
    this.shadow.append(this.tipLayer)

    document.documentElement.append(this.host)

    this.onResize = () => this.sync()
    addEventListener('resize', this.onResize, { passive: true })
  }

  private track(
    target: AnnotatorTarget,
    build: (g: SVGGElement, rect: DOMRect, first: boolean) => void,
  ): TrackedItem {
    const g = svgEl('g')
    if (this.underlay) g.setAttribute('data-underlay', this.underlay)
    this.svg.append(g)
    const item: TrackedItem = { target, g, build, w: -1, h: -1, first: true, tips: [] }
    this.items.push(item)
    this.sync(item)
    this.start()
    return item
  }

  private sync(only?: TrackedItem) {
    for (const item of only ? [only] : this.items) {
      const r = rectOf(item.target)
      const hidden = r === null
      item.g.style.display = hidden ? 'none' : ''
      for (const t of item.tips) t.style.display = hidden ? 'none' : ''
      if (!r) continue
      if (Math.abs(r.width - item.w) > 1 || Math.abs(r.height - item.h) > 1) {
        item.w = r.width
        item.h = r.height
        item.g.textContent = ''
        item.build(item.g, r, item.first)
        item.first = false
      }
      item.g.setAttribute('transform', `translate(${r.left} ${r.top})`)
      for (const t of item.tips) {
        t.style.left = r.left + t._dx + 'px'
        t.style.top = r.top + t._dy + 'px'
      }
    }
  }

  private start() {
    if (this.raf) return
    const tick = () => {
      this.sync()
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  clear() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = null
    this.items = []
    for (const g of [...this.svg.querySelectorAll('g')]) g.remove()
    this.tipLayer.textContent = ''
  }

  fade(item: TrackedItem, dur = 450) {
    const index = this.items.indexOf(item)
    if (index === -1) return
    this.items.splice(index, 1)
    for (const el of [item.g, ...item.tips]) {
      const fading = el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: REDUCED ? 1 : dur,
        easing: 'ease-out',
        fill: 'forwards',
      })
      fading.finished.then(() => el.remove()).catch(() => el.remove())
    }
  }

  dim(item: TrackedItem, opacity = 0.4, dur = 450) {
    if (!this.items.includes(item)) return
    for (const el of [item.g, ...item.tips]) {
      el.animate([{ opacity: 1 }, { opacity }], {
        duration: REDUCED ? 1 : dur,
        easing: 'ease-out',
        fill: 'forwards',
      })
    }
  }

  setHidden(hidden: boolean) {
    this.host.style.visibility = hidden ? 'hidden' : ''
  }

  destroy() {
    this.clear()
    removeEventListener('resize', this.onResize)
    this.host.remove()
  }

  private stroke(g: SVGGElement, d: string, o: StrokeOptions = {}) {
    const {
      width = 2.6,
      texture = this.texture,
      dur = 850,
      delay = 0,
      opacity = 1,
      animate = true,
      cap = 'round',
      arrow = false,
      pen = false,
      ease = pen ? PEN_EASE_CSS : undefined,
      colour = this.colour,
    } = o

    const passes =
      texture === 'pencil'
        ? [
            { w: width * 0.64, op: 0.46, dx: 0, dy: 0, d: 0 },
            { w: width * 0.52, op: 0.34, dx: 0.8, dy: -0.6, d: 60 },
            { w: width * 0.44, op: 0.28, dx: -0.7, dy: 0.7, d: 120 },
          ]
        : [{ w: width, op: 1, dx: 0, dy: 0, d: 0 }]

    const underlay = g.getAttribute('data-underlay')
    if (underlay) {
      const outline = svgEl('path', {
        d,
        fill: 'none',
        stroke: underlay,
        'stroke-width': width + UNDERLAY_EXTRA_PX,
        'stroke-linecap': cap,
        'stroke-linejoin': 'round',
      })
      outline.setAttribute('opacity', String(UNDERLAY_OPACITY * opacity))
      g.append(outline)
      if (animate) drawIn(outline, { dur, delay, ease })
    }

    return Promise.all(
      passes.map((p, i) => {
        const path = svgEl('path', {
          d,
          fill: 'none',
          stroke: colour,
          'stroke-width': p.w,
          'stroke-linecap': cap,
          'stroke-linejoin': 'round',
        })
        path.setAttribute('opacity', String(p.op * opacity))
        applyTexture(path, texture)
        if (p.dx || p.dy) path.setAttribute('transform', `translate(${p.dx} ${p.dy})`)
        g.append(path)
        if (pen && animate && i === 0) this.emitPen(g, path, dur, delay)
        const shaft = animate ? drawIn(path, { dur, delay: delay + p.d, ease }) : Promise.resolve()
        if (!arrow || i !== 0) return shaft
        const head = this.openHead(g, path, p.w, p.op * opacity, texture, colour)
        if (pen && animate) this.emitPen(g, head, PEN_HEAD_MS / this.penScale, delay + dur)
        return Promise.all([
          shaft,
          animate
            ? drawIn(head, {
                dur: PEN_HEAD_MS / this.penScale,
                delay: delay + dur,
                ease: PEN_EASE_CSS,
              })
            : Promise.resolve(),
        ])
      }),
    )
  }

  private penTime(d: string, explicit?: number): number {
    if (explicit !== undefined) return explicit
    const probe = svgEl('path', { d })
    this.defs.append(probe)
    const length = probe.getTotalLength()
    probe.remove()
    const natural = Math.min(PEN_MAX_MS, Math.max(PEN_MIN_MS, (length / PEN_SPEED_PX_PER_S) * 1000))
    return natural / this.penScale
  }

  private emitPen(g: SVGGElement, path: SVGPathElement, dur: number, delay: number) {
    if (!this.onPen || REDUCED) return
    const L = path.getTotalLength()
    const steps = Math.max(8, Math.min(90, Math.round(L / 10)))
    const points = Array.from({ length: steps + 1 }, (_, k) => {
      const p = path.getPointAtLength((L * k) / steps)
      return { x: p.x, y: p.y }
    })
    this.onPen({ g, points, dur, delay })
  }

  private openHead(
    g: SVGGElement,
    shaft: SVGPathElement,
    width: number,
    opacity: number,
    texture: AnnotatorTexture,
    colour: string,
  ) {
    const L = shaft.getTotalLength()
    const tip = shaft.getPointAtLength(L)
    const back = shaft.getPointAtLength(Math.max(0, L - 8))
    const angle = Math.atan2(tip.y - back.y, tip.x - back.x)
    const len = 10 + width
    const spread = 0.5
    const wing = (a: number) =>
      `${f(tip.x - len * Math.cos(a) + rnd(1))} ${f(tip.y - len * Math.sin(a) + rnd(1))}`
    const head = svgEl('path', {
      d: `M${wing(angle - spread)} L${f(tip.x)} ${f(tip.y)} L${wing(angle + spread)}`,
      fill: 'none',
      stroke: colour,
      'stroke-width': width,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
    head.setAttribute('opacity', String(opacity))
    applyTexture(head, texture)
    g.append(head)
    return head
  }

  static roughRoundRect(w: number, h: number, { jitter = 2.2, pad = 9, radius = 16 } = {}) {
    const x = -pad
    const y = -pad
    const W = w + pad * 2
    const H = h + pad * 2
    const R = Math.max(0, Math.min(radius, W / 2 - 2, H / 2 - 2))
    const k = jitter * 2.1
    const P = (a: number, b: number) => `${f(a + rnd(jitter))} ${f(b + rnd(jitter))}`

    let d = `M${P(x + R, y)}`
    d += ` Q${f(x + W / 2 + rnd(k))} ${f(y + rnd(k))} ${P(x + W - R, y)}`
    d += ` Q${f(x + W)} ${f(y)} ${P(x + W, y + R)}`
    d += ` Q${f(x + W + rnd(k))} ${f(y + H / 2 + rnd(k))} ${P(x + W, y + H - R)}`
    d += ` Q${f(x + W)} ${f(y + H)} ${P(x + W - R, y + H)}`
    d += ` Q${f(x + W / 2 + rnd(k))} ${f(y + H + rnd(k))} ${P(x + R, y + H)}`
    d += ` Q${f(x)} ${f(y + H)} ${P(x, y + H - R)}`
    d += ` Q${f(x + rnd(k))} ${f(y + H / 2 + rnd(k))} ${P(x, y + R)}`
    d += ` Q${f(x)} ${f(y)} ${P(x + R, y)}`
    return (
      d + ` q${f(11 + rnd(jitter))} ${f(rnd(jitter))} ${f(17 + rnd(jitter))} ${f(-2 + rnd(jitter))}`
    )
  }

  static radiusOf(target: AnnotatorTarget, extra = 4): number {
    if (!(target instanceof Element)) return extra
    const r = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0
    return r + extra
  }

  outline(target: AnnotatorTarget, o: OutlineOptions = {}): TrackedItem {
    const { jitter = 2.2, pad = 9, radius = Annotator.radiusOf(target) } = o
    return this.track(target, (g, r, first) => {
      const main = Annotator.roughRoundRect(r.width, r.height, { jitter, pad, radius })
      const dur = this.penTime(main, o.dur)
      this.stroke(g, main, {
        ...o,
        width: o.width || 2.6,
        dur,
        animate: first,
        pen: true,
      })
      this.stroke(
        g,
        Annotator.roughRoundRect(r.width, r.height, {
          jitter: jitter * 1.35,
          pad: pad + 2.5,
          radius: radius + 3,
        }),
        {
          ...o,
          width: 1.5,
          opacity: 0.4,
          dur,
          delay: (o.delay ?? 0) + 70,
          animate: first,
          ease: PEN_EASE_CSS,
        },
      )
    })
  }

  highlight(target: AnnotatorTarget, o: HighlightOptions = {}): TrackedItem {
    const { pad = 5, opacity = 0.3, texture = this.texture } = o
    return this.track(target, (g, r, first) => {
      const dur = this.penTime(`M0 0 L${f(r.width + pad * 2)} 0`, o.dur)
      const j = () => rnd(2.4)
      const top = -pad * 0.6
      const bottom = r.height + pad * 0.6
      const d =
        `M${f(-pad + j())} ${f(top + 2 + j())}` +
        ` Q${f(r.width / 2)} ${f(top - 1 + j())} ${f(r.width + pad + j())} ${f(top + j())}` +
        ` L${f(r.width + pad - 2 + j())} ${f(bottom + j())}` +
        ` Q${f(r.width / 2)} ${f(bottom + 2 + j())} ${f(-pad + 2 + j())} ${f(bottom - 1 + j())} Z`
      const block = svgEl('path', { d, fill: o.colour ?? this.colour, stroke: 'none' })
      block.setAttribute('opacity', String(opacity))
      applyTexture(block, texture)
      block.style.transformBox = 'fill-box'
      block.style.transformOrigin = 'left center'
      g.append(block)
      if (first && this.onPen && !REDUCED) {
        this.onPen({
          g,
          points: [
            { x: -pad, y: r.height / 2 },
            { x: r.width + pad, y: r.height / 2 },
          ],
          dur,
          delay: 0,
        })
      }
      if (first) {
        block.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
          duration: REDUCED ? 1 : dur,
          easing: PEN_EASE_CSS,
          fill: 'backwards',
        })
      }
    })
  }

  underline(target: AnnotatorTarget, o: UnderlineOptions = {}): TrackedItem {
    const { jitter = 2.2, gap = 4 } = o
    return this.track(target, (g, r, first) => {
      const y = r.height + gap
      const d = `M-2 ${f(y + rnd(jitter))} Q${f(r.width / 2)} ${f(y + 5 + rnd(jitter))} ${f(r.width + 3)} ${f(y - 1 + rnd(jitter))}`
      const dur = this.penTime(d, o.dur)
      this.stroke(g, d, { ...o, width: o.width || 2.6, dur, animate: first, pen: true })
    })
  }

  arrow(target: AnnotatorTarget, o: ArrowOptions = {}): TrackedItem {
    const { from = 'bottom-right', len = 95 } = o
    return this.track(target, (g, r, first) => {
      const corners: Record<
        AnnotatorCorner,
        { ex: number; ey: number; sx: number; sy: number; bow: number }
      > = {
        'top-left': { ex: 6, ey: -8, sx: -len * 0.75, sy: -len * 0.68, bow: 1 },
        'top-right': {
          ex: r.width - 6,
          ey: -8,
          sx: r.width + len * 0.75,
          sy: -len * 0.68,
          bow: -1,
        },
        'bottom-left': {
          ex: 6,
          ey: r.height + 8,
          sx: -len * 0.75,
          sy: r.height + len * 0.6,
          bow: -1,
        },
        'bottom-right': {
          ex: r.width - 6,
          ey: r.height + 8,
          sx: r.width + len * 0.75,
          sy: r.height + len * 0.6,
          bow: 1,
        },
      }
      const c = corners[from]
      const mx = (c.sx + c.ex) / 2
      const my = (c.sy + c.ey) / 2
      const dx = c.ex - c.sx
      const dy = c.ey - c.sy
      const k = 0.28 * c.bow
      const d = `M${f(c.sx)} ${f(c.sy)} Q${f(mx - dy * k)} ${f(my + dx * k)} ${f(c.ex)} ${f(c.ey)}`
      this.stroke(g, d, {
        ...o,
        width: o.width || 2.6,
        dur: this.penTime(d, o.dur),
        arrow: true,
        animate: first,
        pen: true,
      })
    })
  }

  burst(target: AnnotatorTarget, o: BurstOptions = {}): TrackedItem {
    const {
      corner = 'top-right',
      count = 3,
      spread = 54,
      gap = 12,
      len = 15,
      stagger = 55,
      delay = 0,
      bow = 0.15,
    } = o
    return this.track(target, (g, r, first) => {
      const anchors: Record<AnnotatorCorner, { x: number; y: number; base: number }> = {
        'top-right': { x: r.width, y: 0, base: -45 },
        'top-left': { x: 0, y: 0, base: -135 },
        'bottom-right': { x: r.width, y: r.height, base: 45 },
        'bottom-left': { x: 0, y: r.height, base: 135 },
      }
      const a = anchors[corner]
      const mid = Math.floor(count / 2)
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1)
        const ang = ((a.base - spread / 2 + spread * t) * Math.PI) / 180
        const L = len * (i === mid ? 1.25 : 1) + rnd(4)
        const x1 = a.x + Math.cos(ang) * gap
        const y1 = a.y + Math.sin(ang) * gap
        const x2 = a.x + Math.cos(ang) * (gap + L)
        const y2 = a.y + Math.sin(ang) * (gap + L)
        const cx = (x1 + x2) / 2 - (y2 - y1) * bow
        const cy = (y1 + y2) / 2 + (x2 - x1) * bow
        this.stroke(g, `M${f(x1)} ${f(y1)} Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`, {
          ...o,
          width: o.width || 3.2,
          dur: PEN_FLICK_MS / this.penScale,
          delay: delay + (i * stagger) / this.penScale,
          animate: first,
          pen: o.pen,
        })
      }
    })
  }

  corners(target: AnnotatorTarget, o: CornersOptions = {}): TrackedItem {
    const { jitter = 2, pad = 9, arm = 22, stagger = 70 } = o
    return this.track(target, (g, r, first) => {
      const x = -pad
      const y = -pad
      const W = r.width + pad * 2
      const H = r.height + pad * 2
      const marks: [[number, number], [number, number], [number, number]][] = [
        [
          [x + arm, y],
          [x, y],
          [x, y + arm],
        ],
        [
          [x + W - arm, y],
          [x + W, y],
          [x + W, y + arm],
        ],
        [
          [x + W, y + H - arm],
          [x + W, y + H],
          [x + W - arm, y + H],
        ],
        [
          [x, y + H - arm],
          [x, y + H],
          [x + arm, y + H],
        ],
      ]
      marks.forEach(([a, b, c], i) => {
        const d =
          `M${f(a[0] + rnd(jitter))} ${f(a[1] + rnd(jitter))}` +
          ` Q${f(b[0])} ${f(b[1])} ${f(c[0] + rnd(jitter))} ${f(c[1] + rnd(jitter))}`
        this.stroke(g, d, {
          ...o,
          width: o.width || 3,
          dur: 260,
          delay: i * stagger,
          animate: first,
        })
      })
    })
  }

  tooltip(target: AnnotatorTarget, o: TooltipOptions = {}): TrackedItem {
    const { text = '', delay = 0, offset = 15, icon = '+' } = o

    const tip = document.createElement('div') as AnnotatorTip
    tip.className = 'anno-tip'
    tip.style.background = 'transparent'
    tip.style.color = this.colour
    tip.style.borderColor = this.colour
    tip._dx = 0
    tip._dy = 0
    const i = document.createElement('i')
    i.textContent = icon
    const span = document.createElement('span')
    span.textContent = text
    tip.append(i, span)
    this.tipLayer.append(tip)

    const item = this.track(target, () => {})
    item.tips.push(tip)

    requestAnimationFrame(() => {
      tip._dx = -4
      tip._dy = -(tip.offsetHeight + offset)
      this.sync(item)
      tip.animate(
        [
          { opacity: 0, transform: 'translateY(7px) scale(.92)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: REDUCED ? 1 : 260,
          delay: REDUCED ? 0 : delay,
          easing: 'cubic-bezier(.2,.9,.3,1.2)',
          fill: 'backwards',
        },
      )
    })
    return item
  }

  loop(target: AnnotatorTarget, o: LoopOptions = {}): TrackedItem {
    const { pad = 9, turns = 1.18 } = o
    return this.track(target, (g, r, first) => {
      const cx = r.width / 2
      const cy = r.height / 2
      const rx = r.width / 2 + pad
      const ry = r.height / 2 + pad * 0.85
      const start = -2.5 + rnd(0.3)
      const steps = 72
      const points: string[] = []
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const a = start + t * turns * Math.PI * 2
        const grow = 1 + 0.09 * t
        points.push(
          `${f(cx + rx * grow * Math.cos(a) + rnd(0.6))} ${f(cy + ry * (1 + 0.05 * t) * Math.sin(a) + rnd(0.6))}`,
        )
      }
      const d = `M${points.join(' L')}`
      this.stroke(g, d, {
        ...o,
        width: o.width || 2.6,
        dur: this.penTime(d, o.dur),
        animate: first,
        pen: true,
      })
    })
  }

  bracket(target: AnnotatorTarget, o: BracketOptions = {}): TrackedItem {
    const { gap = 16, depth = 9 } = o
    return this.track(target, (g, r, first) => {
      const x = -gap
      const top = -3
      const bottom = r.height + 3
      const mid = r.height / 2
      const q = Math.min(10, r.height / 6)
      const j = () => rnd(1.2)
      const d =
        `M${f(x + depth + j())} ${f(top)}` +
        ` Q${f(x)} ${f(top)} ${f(x + j())} ${f(top + q)}` +
        ` L${f(x + j())} ${f(mid - q)}` +
        ` Q${f(x)} ${f(mid)} ${f(x - depth)} ${f(mid)}` +
        ` Q${f(x)} ${f(mid)} ${f(x + j())} ${f(mid + q)}` +
        ` L${f(x + j())} ${f(bottom - q)}` +
        ` Q${f(x)} ${f(bottom)} ${f(x + depth + j())} ${f(bottom)}`
      this.stroke(g, d, {
        ...o,
        width: o.width || 2.6,
        dur: this.penTime(d, o.dur),
        animate: first,
        pen: true,
      })
    })
  }

  private placeNote(r: DOMRect, w: number, h: number, avoid: DOMRect[]): NotePlacement {
    const cost = (p: NotePlacement) => {
      const left = r.left + (p.side === 'right' ? r.width + NOTE_GAP_X : -NOTE_GAP_X - w)
      const top = r.top + (p.vertical === 'above' ? -h * 0.6 : r.height + 12)
      const box = new DOMRect(left, top, w, h)
      const overflow =
        Math.max(0, NOTE_MARGIN - box.left) +
        Math.max(0, box.right - (innerWidth - NOTE_MARGIN)) +
        Math.max(0, NOTE_MARGIN - box.top) +
        Math.max(0, box.bottom - (innerHeight - NOTE_MARGIN))
      const covered = [r, ...avoid].reduce((sum, other) => sum + overlapArea(box, other), 0)
      return overflow * w + covered
    }
    const best = NOTE_PLACEMENTS.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    return { ...best, tilt: best.tilt + rnd(NOTE_TILT_JITTER * 2) }
  }

  private handwriting(text: string, colour: string, halo?: string, fontSize?: number) {
    const tip = document.createElement('div') as AnnotatorTip
    tip.className = 'anno-note'
    tip.style.color = colour
    if (fontSize) tip.style.fontSize = `${fontSize}px`
    if (halo) tip.style.textShadow = `0 0 3px ${halo}, 0 0 8px ${halo}`
    tip._dx = 0
    tip._dy = 0
    for (const line of text.split('\n')) {
      const ink = document.createElement('span')
      ink.textContent = line
      tip.append(ink)
    }
    if (tip.children.length > 1) {
      tip.classList.add('anno-note--lines')
      tip.style.lineHeight = '1.15'
    }
    this.tipLayer.append(tip)
    const fullWidth = tip.offsetWidth
    tip.dataset.fullWidth = String(fullWidth)
    return { tip, fullWidth }
  }

  private writingMs(text: string, charsPerSecond: number) {
    return REDUCED ? 1 : (text.length / (charsPerSecond * this.penScale)) * 1000
  }

  private writingPen(
    g: SVGGElement,
    text: string,
    box: { x: number; y: number; w: number; h: number },
    tilt: number,
    pivot: number,
    dur: number,
    delay: number,
  ) {
    if (!this.onPen || REDUCED) return
    const baseline = box.y + box.h * 0.62
    const slope = Math.tan((tilt * Math.PI) / 180)
    const letters = Math.max(1, text.length)
    const count = letters * 4
    const points = Array.from({ length: count + 1 }, (_, k) => {
      const t = k / count
      const x = box.x + 6 + t * (box.w - 12)
      const bob = Math.sin(t * letters * Math.PI * 2) * 5
      return { x, y: baseline + (x - pivot) * slope - Math.abs(bob) }
    })
    this.onPen({ g, points, dur, delay, linear: true })
  }

  private revealWriting(tip: HTMLElement, fullWidth: number, dur: number, delay: number) {
    const lines = [...tip.children] as HTMLElement[]
    if (lines.length > 1) {
      tip.style.width = `${fullWidth}px`
      const total = lines.reduce((sum, line) => sum + (line.textContent?.length ?? 0), 0) || 1
      let start = delay
      for (const line of lines) {
        const lineMs = (dur * (line.textContent?.length ?? 0)) / total
        line.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
          duration: REDUCED ? 1 : lineMs,
          delay: REDUCED ? 0 : start,
          easing: 'linear',
          fill: 'both',
        })
        start += lineMs
      }
      return
    }
    tip.animate([{ width: '0px' }, { width: `${fullWidth}px` }], {
      duration: dur,
      delay: REDUCED ? 0 : delay,
      easing: 'linear',
      fill: 'both',
    })
  }

  note(target: AnnotatorTarget, o: NoteOptions = {}): TrackedItem {
    const { text = '', delay = 0, charsPerSecond = 9, width = 2.2, colour = this.colour } = o
    const writeMs = this.writingMs(text, charsPerSecond)
    const { tip, fullWidth } = this.handwriting(text, colour, o.halo, o.fontSize)
    let placement: NotePlacement | null = null

    const item = this.track(target, (g, r, first) => {
      const w = fullWidth
      const h = tip.offsetHeight
      placement ??= this.placeNote(r, w, h, o.avoid ?? [])
      const { side, vertical, tilt } = placement
      tip.style.transformOrigin = side === 'right' ? 'left bottom' : 'right bottom'
      tip.style.transform = `rotate(${tilt}deg)`
      const tx = side === 'right' ? r.width + NOTE_GAP_X : -NOTE_GAP_X - w
      const ty = vertical === 'above' ? -h * 0.6 : r.height + 12
      tip._dx = tx
      tip._dy = ty
      if (first) {
        this.writingPen(
          g,
          text,
          { x: tx, y: ty, w, h },
          tilt,
          side === 'right' ? tx : tx + w,
          writeMs,
          delay,
        )
      }

      const sx = side === 'right' ? tx + 2 : tx + w - 2
      const sy = vertical === 'above' ? ty + h + 2 : ty + h * 0.5
      const ex = side === 'right' ? r.width + 14 : -14
      const ey = vertical === 'above' ? r.height * 0.78 : r.height * 0.6
      const cx = side === 'right' ? sx - 6 : sx + 6
      const cy = Math.max(sy, ey) + 14
      const d = `M${f(sx)} ${f(sy)} Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`
      this.stroke(g, d, {
        width,
        colour,
        dur: this.penTime(d),
        delay: delay + writeMs + 120,
        arrow: true,
        animate: first,
        pen: true,
      })
    })
    item.tips.push(tip)
    this.sync(item)
    this.revealWriting(tip, fullWidth, writeMs, delay)
    return item
  }

  private clearOfLabels(self: HTMLElement, x: number, y: number, w: number, h: number): number {
    const others = [...this.tipLayer.children]
      .filter((el) => el !== self)
      .map((el) => {
        const b = el.getBoundingClientRect()
        const width = Number((el as HTMLElement).dataset.fullWidth) || b.width
        return new DOMRect(b.left, b.top, width, b.height)
      })
      .filter((b) => b.width > 0 && b.height > 0)
    const hits = (dy: number) =>
      others.some((b) => x < b.right && x + w > b.left && y + dy < b.bottom && y + dy + h > b.top)
    for (const step of LABEL_NUDGE_STEPS) {
      if (!hits(step * h)) return step * h
    }
    return 0
  }

  write(target: AnnotatorTarget, o: WriteOptions = {}): TrackedItem {
    const { text = '', delay = 0, charsPerSecond = 9, colour = this.colour, tilt = 0 } = o
    const writeMs = this.writingMs(text, charsPerSecond)
    const { tip, fullWidth } = this.handwriting(text, colour, o.halo)
    tip.style.transformOrigin = 'center'
    tip.style.transform = `rotate(${tilt}deg)`

    let nudge: number | null = null
    const item = this.track(target, (g, r, first) => {
      const w = fullWidth
      const h = tip.offsetHeight
      const tx = r.width / 2 - w / 2
      nudge ??= this.clearOfLabels(tip, r.left + tx, r.top + r.height / 2 - h / 2, w, h)
      const ty = r.height / 2 - h / 2 + nudge
      tip._dx = tx
      tip._dy = ty
      if (first) this.writingPen(g, text, { x: tx, y: ty, w, h }, tilt, tx + w / 2, writeMs, delay)
    })
    item.tips.push(tip)
    this.sync(item)
    this.revealWriting(tip, fullWidth, writeMs, delay)
    return item
  }

  polyline(target: AnnotatorTarget, o: PolylineOptions): TrackedItem {
    const { points, smooth = false, dashed = false, jitter = 1.2 } = o
    return this.track(target, (g, r, first) => {
      const pts = points.map((p) => ({
        x: p.x * r.width + rnd(jitter),
        y: p.y * r.height + rnd(jitter),
      }))
      if (pts.length < 2) return
      const d = smooth ? smoothPath(pts) : `M${pts.map((p) => `${f(p.x)} ${f(p.y)}`).join(' L')}`
      const dur = this.penTime(d, o.dur)
      if (o.fill) {
        const shade = svgEl('path', { d: `${d} Z`, fill: o.colour ?? this.colour, stroke: 'none' })
        shade.setAttribute('opacity', '0')
        g.append(shade)
        shade.animate([{ opacity: 0 }, { opacity: FILL_OPACITY * (o.opacity ?? 1) }], {
          duration: REDUCED ? 1 : FILL_FADE_MS,
          delay: REDUCED || !first ? 0 : (o.delay ?? 0) + dur,
          fill: 'forwards',
        })
      }
      if (!dashed) {
        this.stroke(g, d, { ...o, width: o.width || 2.6, dur, animate: first, pen: true })
        return
      }
      const id = `anno-dash-${++dashCounter}`
      const mask = svgEl('mask', {
        id,
        maskUnits: 'userSpaceOnUse',
        x: -1e4,
        y: -1e4,
        width: 2e4,
        height: 2e4,
      })
      const reveal = svgEl('path', {
        d,
        fill: 'none',
        stroke: '#fff',
        'stroke-width': (o.width || 2.6) + 8,
        'stroke-linecap': 'round',
      })
      mask.append(reveal)
      this.defs.append(mask)
      const underlay = g.getAttribute('data-underlay')
      if (underlay) {
        const outline = svgEl('path', {
          d,
          fill: 'none',
          stroke: underlay,
          'stroke-width': (o.width || 2.6) + UNDERLAY_EXTRA_PX,
          'stroke-linecap': 'round',
          'stroke-dasharray': '9 7',
          mask: `url(#${id})`,
        })
        outline.setAttribute('opacity', String(UNDERLAY_OPACITY * (o.opacity ?? 1)))
        g.append(outline)
      }
      const visible = svgEl('path', {
        d,
        fill: 'none',
        stroke: o.colour ?? this.colour,
        'stroke-width': o.width || 2.6,
        'stroke-linecap': 'round',
        'stroke-dasharray': '9 7',
        mask: `url(#${id})`,
      })
      visible.setAttribute('opacity', String(o.opacity ?? 1))
      applyTexture(visible, o.texture ?? this.texture)
      g.append(visible)
      if (first) {
        this.emitPen(g, reveal, dur, o.delay ?? 0)
        drawIn(reveal, { dur, delay: o.delay ?? 0, ease: PEN_EASE_CSS })
      }
      if (o.arrow) {
        const head = this.openHead(
          g,
          visible,
          o.width || 2.6,
          o.opacity ?? 1,
          o.texture ?? this.texture,
          o.colour ?? this.colour,
        )
        if (first) {
          this.emitPen(g, head, PEN_HEAD_MS / this.penScale, (o.delay ?? 0) + dur)
          drawIn(head, {
            dur: PEN_HEAD_MS / this.penScale,
            delay: (o.delay ?? 0) + dur,
            ease: PEN_EASE_CSS,
          })
        }
      }
    })
  }

  backdrop(target: AnnotatorTarget, points: PenPoint[], colour: string): TrackedItem {
    return this.track(target, (g, r, first) => {
      const d = `M${points.map((p) => `${f(p.x * r.width)} ${f(p.y * r.height)}`).join(' L')} Z`
      const shade = svgEl('path', { d, fill: colour, stroke: 'none' })
      g.append(shade)
      shade.animate([{ opacity: first ? 0 : BACKDROP_OPACITY }, { opacity: BACKDROP_OPACITY }], {
        duration: REDUCED || !first ? 1 : BACKDROP_FADE_MS,
        fill: 'forwards',
      })
    })
  }

  marker(target: AnnotatorTarget, o: StrokeOptions = {}): TrackedItem {
    const { width = 2.4 } = o
    return this.track(target, (g, r, first) => {
      const cx = r.width / 2
      const cy = r.height / 2
      const radius = 5
      const d =
        `M${f(cx + radius)} ${f(cy)}` +
        ` A${radius} ${radius} 0 1 1 ${f(cx - radius)} ${f(cy + 0.1)}` +
        ` A${radius} ${radius} 0 1 1 ${f(cx + radius)} ${f(cy)}`
      const dot = svgEl('circle', {
        cx: f(cx),
        cy: f(cy),
        r: radius - 1.5,
        fill: o.colour ?? this.colour,
      })
      dot.setAttribute('opacity', String(o.opacity ?? 1))
      g.append(dot)
      const dur = this.penTime(d, o.dur)
      if (first) {
        dot.animate([{ opacity: 0 }, { opacity: o.opacity ?? 1 }], {
          duration: REDUCED ? 1 : 180,
          delay: REDUCED ? 0 : (o.delay ?? 0) + dur,
          fill: 'backwards',
        })
      }
      this.stroke(g, d, { ...o, width, dur, animate: first, pen: true })
    })
  }

  ghost(target: AnnotatorTarget): TrackedItem {
    return this.track(target, (g, r) => {
      g.append(
        svgEl('rect', {
          x: 0,
          y: 0,
          width: f(r.width),
          height: f(r.height),
          fill: 'none',
          stroke: '#8a8a8a',
          'stroke-width': 1.2,
          'stroke-dasharray': '4 4',
        }),
      )
    })
  }

  strike(target: AnnotatorTarget, o: StrokeOptions = {}): TrackedItem {
    return this.track(target, (g, r, first) => {
      const y = r.height / 2
      const d = `M-4 ${f(y + 3 + rnd(2))} Q${f(r.width / 2)} ${f(y - 2 + rnd(2))} ${f(r.width + 4)} ${f(y - 3 + rnd(2))}`
      this.stroke(g, d, {
        ...o,
        width: o.width || 2.6,
        dur: this.penTime(d, o.dur),
        animate: first,
        pen: true,
      })
    })
  }

  async reveal(target: Element) {
    target.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' })
    let last: number | null = null
    let still = 0
    while (still < 3) {
      await new Promise((r) => requestAnimationFrame(r))
      const y = target.getBoundingClientRect().top
      still = last !== null && Math.abs(y - last) < 0.5 ? still + 1 : 0
      last = y
    }
  }

  run(
    target: Element,
    {
      text = '',
      underlineTarget = null,
      corner = 'top-right',
      from = 'bottom-right',
    }: RunOptions = {},
  ) {
    this.clear()
    this.outline(target)
    this.burst(target, { corner, delay: 320 })
    if (text) this.tooltip(target, { text, delay: 640 })
    setTimeout(() => this.arrow(target, { from }), 720)
    if (underlineTarget) setTimeout(() => this.underline(underlineTarget), 1160)
  }
}

const NS = 'http://www.w3.org/2000/svg'
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

const INK_LIGHT = '#cf5a22'
const INK_DARK = '#ff9061'
export const INK = matchMedia('(prefers-color-scheme: dark)').matches ? INK_DARK : INK_LIGHT

export type AnnotatorCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export type AnnotatorTexture = 'marker' | 'pencil' | 'clean'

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

interface TrackedItem {
  target: Element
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
  private markerId: string | null = null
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

  private arrowMarker(): string {
    if (this.markerId) return this.markerId
    this.markerId = 'anno-head'
    const m = svgEl('marker', {
      id: this.markerId,
      viewBox: '0 0 10 10',
      refX: '7.5',
      refY: '5',
      markerWidth: '4.4',
      markerHeight: '4.4',
      orient: 'auto-start-reverse',
    })
    m.append(svgEl('path', { d: 'M0.5 0.5 L10 5 L0.5 9.5 L2.8 5 Z', fill: this.colour }))
    this.defs.append(m)
    return this.markerId
  }

  private track(
    target: Element,
    build: (g: SVGGElement, rect: DOMRect, first: boolean) => void,
  ): TrackedItem {
    const g = svgEl('g')
    this.svg.append(g)
    const item: TrackedItem = { target, g, build, w: -1, h: -1, first: true, tips: [] }
    this.items.push(item)
    this.sync(item)
    this.start()
    return item
  }

  private sync(only?: TrackedItem) {
    for (const item of only ? [only] : this.items) {
      const r = item.target.getBoundingClientRect()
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
    } = o

    const passes =
      texture === 'pencil'
        ? [
            { w: width * 0.64, op: 0.46, dx: 0, dy: 0, d: 0 },
            { w: width * 0.52, op: 0.34, dx: 0.8, dy: -0.6, d: 60 },
            { w: width * 0.44, op: 0.28, dx: -0.7, dy: 0.7, d: 120 },
          ]
        : [{ w: width, op: 1, dx: 0, dy: 0, d: 0 }]

    return Promise.all(
      passes.map((p, i) => {
        const path = svgEl('path', {
          d,
          fill: 'none',
          stroke: this.colour,
          'stroke-width': p.w,
          'stroke-linecap': cap,
          'stroke-linejoin': 'round',
        })
        path.setAttribute('opacity', String(p.op * opacity))
        const filt = FILTER_FOR[texture]
        if (filt) path.setAttribute('filter', `url(#${filt})`)
        if (p.dx || p.dy) path.setAttribute('transform', `translate(${p.dx} ${p.dy})`)
        if (arrow && i === 0) path.setAttribute('marker-end', `url(#${this.arrowMarker()})`)
        g.append(path)
        return animate ? drawIn(path, { dur, delay: delay + p.d }) : Promise.resolve()
      }),
    )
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
    return d + ` q${f(11 + rnd(jitter))} ${f(rnd(jitter))} ${f(17 + rnd(jitter))} ${f(-2 + rnd(jitter))}`
  }

  static radiusOf(target: Element, extra = 4): number {
    const r = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0
    return r + extra
  }

  outline(target: Element, o: OutlineOptions = {}): TrackedItem {
    const { jitter = 2.2, pad = 9, dur = 900, radius = Annotator.radiusOf(target) } = o
    return this.track(target, (g, r, first) => {
      this.stroke(g, Annotator.roughRoundRect(r.width, r.height, { jitter, pad, radius }), {
        ...o,
        width: o.width || 2.6,
        dur,
        animate: first,
      })
      this.stroke(
        g,
        Annotator.roughRoundRect(r.width, r.height, {
          jitter: jitter * 1.35,
          pad: pad + 2.5,
          radius: radius + 3,
        }),
        { ...o, width: 1.5, opacity: 0.4, dur: dur + 60, delay: 120, animate: first },
      )
    })
  }

  highlight(target: Element, o: HighlightOptions = {}): TrackedItem {
    const { dur = 700, pad = 5, opacity = 0.3 } = o
    return this.track(target, (g, r, first) => {
      const y = r.height / 2
      const sag = Math.max(3, r.height * 0.04)
      const d = `M${-pad} ${f(y + sag)} Q${f(r.width / 2)} ${f(y - sag * 1.6)} ${f(r.width + pad)} ${f(y + sag * 0.6)}`
      g.style.mixBlendMode = 'multiply'
      this.stroke(g, d, { ...o, cap: 'butt', opacity, width: r.height + pad * 2, dur, animate: first })
    })
  }

  underline(target: Element, o: UnderlineOptions = {}): TrackedItem {
    const { jitter = 2.2, dur = 460, gap = 4 } = o
    return this.track(target, (g, r, first) => {
      const y = r.height + gap
      const d = `M-2 ${f(y + rnd(jitter))} Q${f(r.width / 2)} ${f(y + 5 + rnd(jitter))} ${f(r.width + 3)} ${f(y - 1 + rnd(jitter))}`
      this.stroke(g, d, { ...o, width: o.width || 2.6, dur, animate: first })
    })
  }

  arrow(target: Element, o: ArrowOptions = {}): TrackedItem {
    const { dur = 700, from = 'bottom-right', len = 95 } = o
    return this.track(target, (g, r, first) => {
      const corners: Record<
        AnnotatorCorner,
        { ex: number; ey: number; sx: number; sy: number; bow: number }
      > = {
        'top-left': { ex: 6, ey: -8, sx: -len * 0.75, sy: -len * 0.68, bow: 1 },
        'top-right': { ex: r.width - 6, ey: -8, sx: r.width + len * 0.75, sy: -len * 0.68, bow: -1 },
        'bottom-left': { ex: 6, ey: r.height + 8, sx: -len * 0.75, sy: r.height + len * 0.6, bow: -1 },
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
      this.stroke(g, d, { ...o, width: o.width || 2.6, dur, arrow: true, animate: first })
    })
  }

  burst(target: Element, o: BurstOptions = {}): TrackedItem {
    const { corner = 'top-right', count = 3, spread = 54, gap = 12, len = 15, stagger = 55, delay = 0 } = o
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
        const cx = (x1 + x2) / 2 - (y2 - y1) * 0.15
        const cy = (y1 + y2) / 2 + (x2 - x1) * 0.15
        this.stroke(g, `M${f(x1)} ${f(y1)} Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`, {
          ...o,
          width: o.width || 3.2,
          dur: 190,
          delay: delay + i * stagger,
          animate: first,
        })
      }
    })
  }

  corners(target: Element, o: CornersOptions = {}): TrackedItem {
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
        this.stroke(g, d, { ...o, width: o.width || 3, dur: 260, delay: i * stagger, animate: first })
      })
    })
  }

  tooltip(target: Element, o: TooltipOptions = {}): TrackedItem {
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
    { text = '', underlineTarget = null, corner = 'top-right', from = 'bottom-right' }: RunOptions = {},
  ) {
    this.clear()
    this.outline(target)
    this.burst(target, { corner, delay: 320 })
    if (text) this.tooltip(target, { text, delay: 640 })
    setTimeout(() => this.arrow(target, { from }), 720)
    if (underlineTarget) setTimeout(() => this.underline(underlineTarget), 1160)
  }
}

export default Annotator

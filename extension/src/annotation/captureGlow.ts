import { markAsBuiUi } from '@/browser/dom'
const GLOW_TOTAL_MS = 1300
const GLOW_Z_INDEX = 2147483645
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

const STYLE = `
  :host { all: initial }
  .glow, .band { position: fixed; inset: 0; pointer-events: none; }
  .glow {
    box-shadow:
      inset 0 0 44px 8px rgba(255, 112, 64, 0.55),
      inset 0 0 100px 18px rgba(255, 170, 110, 0.16),
      inset 0 0 18px 2px rgba(255, 92, 150, 0.4);
  }
  .band {
    padding: 5px;
    background: linear-gradient(115deg, #ff6a3d, #ffb36b, #ff5c9a, #ffd08a, #ff6a3d);
    background-size: 300% 300%;
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    filter: blur(7px);
  }
`

export function showCaptureGlow() {
  const host = document.createElement('div')
  markAsBuiUi(host)
  host.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:${GLOW_Z_INDEX}`
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = STYLE
  const glow = document.createElement('div')
  glow.className = 'glow'
  const band = document.createElement('div')
  band.className = 'band'
  shadow.append(style, glow, band)
  document.documentElement.append(host)

  const fade = [
    { opacity: 0 },
    { opacity: 1, offset: 0.18 },
    { opacity: 0.85, offset: 0.45 },
    { opacity: 0 },
  ]
  const timing = {
    duration: REDUCED ? 400 : GLOW_TOTAL_MS,
    easing: 'ease-out',
    fill: 'forwards' as const,
  }
  glow.animate(fade, timing)
  const done = band.animate(fade, timing).finished
  if (!REDUCED) {
    band.animate([{ backgroundPosition: '0% 50%' }, { backgroundPosition: '100% 50%' }], {
      duration: GLOW_TOTAL_MS,
      easing: 'linear',
    })
  }
  done.then(() => host.remove()).catch(() => host.remove())
}

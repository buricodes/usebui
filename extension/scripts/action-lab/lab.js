const byId = (id) => document.getElementById(id)

function log(text) {
  const item = document.createElement('li')
  item.textContent = `${new Date().toLocaleTimeString()}  ${text}`
  byId('log').prepend(item)
}

function setStatus(id, text) {
  byId(id).textContent = text
  log(text)
}

byId('plan').addEventListener('change', (event) => {
  setStatus('plan-status', `Plan: ${event.target.selectedOptions[0].text}`)
})

byId('search-form').addEventListener('submit', (event) => {
  event.preventDefault()
  setStatus('search-status', `Searched for "${byId('search').value}"`)
})

function closeNotice(how) {
  byId('notice').hidden = true
  setStatus('notice-status', `Notice: closed with ${how}`)
}
byId('show-notice').addEventListener('click', () => {
  byId('notice').hidden = false
  setStatus('notice-status', 'Notice: open')
})
byId('close-notice').addEventListener('click', () => closeNotice('the Close button'))
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !byId('notice').hidden) closeNotice('Escape')
})

const fruit = Array.from(document.querySelectorAll('#fruit [role="option"]'))
let highlighted = 0
byId('fruit').addEventListener('keydown', (event) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step) return
  event.preventDefault()
  fruit[highlighted].setAttribute('aria-selected', 'false')
  highlighted = Math.min(fruit.length - 1, Math.max(0, highlighted + step))
  fruit[highlighted].setAttribute('aria-selected', 'true')
  setStatus('fruit-status', `Highlighted: ${fruit[highlighted].textContent}`)
})

const menu = byId('products-menu')
byId('products').addEventListener('mouseenter', () => {
  menu.hidden = false
  setStatus('hover-status', 'Products menu opened by hover')
})
document.querySelector('.menu').addEventListener('mouseleave', () => {
  menu.hidden = true
})
byId('laptops').addEventListener('click', () => setStatus('hover-status', 'Clicked Laptops'))
byId('help').addEventListener('mouseenter', () => {
  byId('tip').hidden = false
  setStatus('hover-status', 'Tooltip shown by hover')
})

function describeToggles() {
  const email = byId('email').checked ? 'on' : 'off'
  const dark = byId('dark').getAttribute('aria-checked') === 'true' ? 'on' : 'off'
  const bold = byId('bold').getAttribute('aria-pressed') === 'true' ? 'on' : 'off'
  setStatus('toggle-status', `Email updates ${email}, dark mode ${dark}, bold ${bold}`)
}
function flip(button, attribute) {
  button.setAttribute(attribute, String(button.getAttribute(attribute) !== 'true'))
  describeToggles()
}
byId('email').addEventListener('change', describeToggles)
byId('dark').addEventListener('click', () => flip(byId('dark'), 'aria-checked'))
byId('bold').addEventListener('click', () => flip(byId('bold'), 'aria-pressed'))

const timeline = byId('timeline')
const LENGTH_S = 600
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
function describeSliders() {
  const now = Number(timeline.getAttribute('aria-valuenow'))
  setStatus('slider-status', `Volume ${byId('volume').value}, timeline at ${clock(now)}`)
}
function seekTo(clientX) {
  const rect = timeline.getBoundingClientRect()
  const share = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
  const seconds = Math.round(share * LENGTH_S)
  timeline.setAttribute('aria-valuenow', String(seconds))
  timeline.setAttribute('aria-valuetext', `${clock(seconds)} of ${clock(LENGTH_S)}`)
  byId('timeline-fill').style.width = `${share * 100}%`
}
let dragging = false
timeline.addEventListener('pointerdown', (event) => {
  dragging = true
  seekTo(event.clientX)
})
window.addEventListener('pointermove', (event) => {
  if (dragging) seekTo(event.clientX)
})
window.addEventListener('pointerup', () => {
  if (!dragging) return
  dragging = false
  describeSliders()
})
byId('volume').addEventListener('change', describeSliders)

const speakerVolume = byId('speaker-volume')
byId('speaker-area').addEventListener('mouseover', () => speakerVolume.classList.add('open'))
byId('speaker-area').addEventListener('mouseleave', () => speakerVolume.classList.remove('open'))
let adjusting = false
function setSpeaker(clientX) {
  const rect = speakerVolume.getBoundingClientRect()
  const level = Math.round(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * 100)
  speakerVolume.setAttribute('aria-valuenow', String(level))
  speakerVolume.style.setProperty('--level', `${level}%`)
}
speakerVolume.addEventListener('pointerdown', (event) => {
  adjusting = true
  setSpeaker(event.clientX)
})
window.addEventListener('pointermove', (event) => {
  if (adjusting) setSpeaker(event.clientX)
})
window.addEventListener('pointerup', () => {
  if (!adjusting) return
  adjusting = false
  setStatus('slider-status', `Speaker volume ${speakerVolume.getAttribute('aria-valuenow')}`)
})

for (const type of ['keydown', 'mouseover', 'click', 'change']) {
  document.addEventListener(
    type,
    (event) => {
      if (event.target.closest?.('.log')) return
      const name = event.target.id || event.target.tagName.toLowerCase()
      const key = type === 'keydown' ? ` ${event.key}` : ''
      if (type !== 'mouseover' || event.target.id) log(`${type}${key} on ${name}`)
    },
    true,
  )
}

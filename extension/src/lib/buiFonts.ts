export const BUI_SANS_FONT = "'Bui Haas Grot', system-ui, sans-serif"
export const BUI_MONO_FONT = "'Bui Neue Montreal Mono', ui-monospace, monospace"

function resolveFontUrl(path: string): string {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) return chrome.runtime.getURL(path)
  return `/${path}`
}

export function buildBuiFontFaceCss(): string {
  const roman = resolveFontUrl('fonts/haasGrotTextWeb55Roman.woff2')
  const bold = resolveFontUrl('fonts/haasGrotTextWeb55RomanBold.woff2')
  const mono = resolveFontUrl('fonts/ppNeueMontrealMonoMedium.woff2')

  return `
@font-face {
  font-family: 'Bui Haas Grot';
  src: url('${roman}') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'Bui Haas Grot';
  src: url('${bold}') format('woff2');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'Bui Neue Montreal Mono';
  src: url('${mono}') format('woff2');
  font-weight: 500;
  font-style: normal;
  font-display: swap;
}
`
}

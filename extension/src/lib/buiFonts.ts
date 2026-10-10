import { extensionAssetUrl } from './extensionAsset'

export const BUI_SANS_FONT = "'Bui Haas Grot', system-ui, sans-serif"

export function buildBuiFontFaceCss(): string {
  const roman = extensionAssetUrl('fonts/haasGrotTextWeb55Roman.woff2')
  const bold = extensionAssetUrl('fonts/haasGrotTextWeb55RomanBold.woff2')
  const mono = extensionAssetUrl('fonts/ppNeueMontrealMonoMedium.woff2')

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

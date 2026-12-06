const SECTION_ICONS: [RegExp, string][] = [
  [
    /review|rating|stars/i,
    'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z',
  ],
  [/price|cost|value|deal|budget/i, 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01'],
  [
    /who|suits|whom|best for/i,
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6',
  ],
  [
    /pros|cons|good|bad|complain|praise/i,
    'M7 10v10H3V10zM7 10l4-7a2.5 2.5 0 0 1 2.5 3L13 10h6a2 2 0 0 1 2 2.3l-1.3 6A2 2 0 0 1 17.7 20H7',
  ],
  [/spec|feature|detail|size|light/i, 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
  [
    /link|source|where/i,
    'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  ],
  [
    /deliver|shipping|arriv/i,
    'M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  ],
  [/warranty|return|guarantee/i, 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z'],
  [/verdict|recommend|pick|summary|compar/i, 'M5 12l4.5 4.5L19 7'],
]

const DEFAULT_ICON = 'M4 6h16M4 12h16M4 18h10'

export function sectionIconPath(title: string): string {
  return SECTION_ICONS.find(([pattern]) => pattern.test(title))?.[1] ?? DEFAULT_ICON
}

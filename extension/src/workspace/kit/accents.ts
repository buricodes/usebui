const PANEL_ACCENTS = ['#F5D33F', '#F79E6D', '#C8A5EC', '#7CC7EE']

export function accentAt(position: number): string {
  return PANEL_ACCENTS[position % PANEL_ACCENTS.length] ?? '#F5D33F'
}

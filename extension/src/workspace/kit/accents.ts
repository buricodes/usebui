const PANEL_ACCENTS = ['#FF9061', '#FFC49E', '#6EE7B7', '#A5B4FC']

export function accentAt(position: number): string {
  return PANEL_ACCENTS[position % PANEL_ACCENTS.length] ?? '#FF9061'
}

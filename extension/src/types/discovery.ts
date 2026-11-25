export type Landmark = 'sidebar' | 'top nav' | 'body' | 'footer'

export type DiscoverHeading = { id: string; text: string; level: number }

export type DiscoverLink = {
  id: string
  label: string
  href: string
  landmark: Landmark
  path?: string
  description?: string
}

export type DiscoverPage = {
  url: string
  title: string
  headings: DiscoverHeading[]
  text: string
  links: DiscoverLink[]
}

export type PageSnapshot = DiscoverPage & { location?: string[] }

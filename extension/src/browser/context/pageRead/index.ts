import type { PageRead } from '@/types/api/models.generated'

import { readRoot } from './pageRoot'
import { readImages } from './readImages'
import { readLinks } from './readLinks'
import { readSections } from './readSections'
import { readTables } from './readTables'
import { readSiteIdentity } from './siteIdentity'

const MAX_SECTION_CHARS = 40000

export function readPage(): PageRead {
  const root = readRoot()
  const { sections, truncated } = readSections(root, MAX_SECTION_CHARS)
  return {
    url: location.href,
    title: document.title,
    ...readSiteIdentity(),
    sections,
    tables: readTables(root),
    images: readImages(root),
    links: readLinks(root),
    ...(truncated ? { truncated } : {}),
  }
}

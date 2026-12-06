import type { ComponentType } from 'react'

import type { PanelPartKind } from '@/types/api/models.generated'

import { ChoicesView, SuggestionsView } from './AskParts'
import { ChartView } from './chart/ChartView'
import { MetricView } from './MetricView'
import { StepsView } from './StepsView'
import { GalleryView } from './GalleryView'
import { ItemsView } from './ItemsView'
import type { PartViewProps } from './panelPart'
import { TableView } from './TableView'
import { CalloutView, HeadingView, ListView, ParagraphView, PointsView } from './TextParts'

type PartViews = { [K in PanelPartKind]: ComponentType<PartViewProps<K>> }

export const PART_VIEWS: PartViews = {
  heading: HeadingView,
  paragraph: ParagraphView,
  list: ListView,
  points: PointsView,
  items: ItemsView,
  gallery: GalleryView,
  table: TableView,
  chart: ChartView,
  metric: MetricView,
  steps: StepsView,
  callout: CalloutView,
  choices: ChoicesView,
  suggestions: SuggestionsView,
}

import type {
  CalloutPart,
  ChartPart,
  ChoicesPart,
  GalleryPart,
  HeadingPart,
  ItemsPart,
  ListPart,
  MetricPart,
  PanelPartKind,
  ParagraphPart,
  PointsPart,
  StepsPart,
  SuggestionsPart,
  TablePart,
} from '@/types/api/models.generated'

export type PanelPart =
  | HeadingPart
  | ParagraphPart
  | ListPart
  | PointsPart
  | ItemsPart
  | GalleryPart
  | TablePart
  | ChartPart
  | MetricPart
  | StepsPart
  | CalloutPart
  | ChoicesPart
  | SuggestionsPart

export type PartOf<K extends PanelPartKind> = Extract<PanelPart, { kind: K }>

export type PartViewProps<K extends PanelPartKind> = {
  part: PartOf<K>
  position: number
  onAsk: (text: string) => void
}

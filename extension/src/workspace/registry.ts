import { z } from 'zod'
import type { TamboComponent } from '@tambo-ai/react'

import { PageLocationsCard } from '@/workspace/cards/PageLocationsCard'
import { MetricCard } from '@/workspace/cards/MetricCard'
import { SummaryCard } from '@/workspace/cards/SummaryCard'
import { TipCallout } from '@/workspace/cards/TipCallout'
import { TimeSeriesCard } from '@/workspace/cards/TimeSeriesCard'
import { ProgressStepsCard } from '@/workspace/cards/ProgressStepsCard'

const statBreakdownItemSchema = z.object({
  label: z.string(),
  value: z.string(),
})

const metricCardDataSchema = z.object({
  id: z.string(),
  label: z.string(),
  accentColor: z.string(),
  badge: z.string(),
  value: z.string(),
  unit: z.string(),
  progressPercent: z.number(),
  caption: z.array(z.string()),
  breakdown: z.array(statBreakdownItemSchema),
  breakdownLayout: z.enum(['grouped', 'stacked']),
  sparkline: z.array(z.number()).optional(),
  note: z.string().optional(),
})

const timeSeriesCardPropsSchema = z.object({
  title: z.string(),
  ranges: z.array(z.enum(['Day', 'Week', 'Month'])),
  bars: z.array(z.number()),
  timeLabels: z.array(z.string()),
})

const workStepSchema = z.object({
  name: z.string(),
  meta: z.string(),
  status: z.enum(['done', 'active', 'pending']),
})

const progressStepsCardPropsSchema = z.object({
  title: z.string(),
  steps: z.array(workStepSchema),
})

const pageTargetSchema = z.object({
  step: z.string(),
  name: z.string(),
  where: z.string(),
  tint: z.string(),
})

const pageLocationsCardPropsSchema = z.object({
  title: z.string(),
  note: z.string(),
  targets: z.array(pageTargetSchema),
  quickActions: z.array(z.string()),
})

const tipCalloutPropsSchema = z.object({
  text: z.string(),
})

const summaryPointSchema = z.object({
  label: z.string(),
  labelColor: z.string(),
  description: z.string(),
})

const summaryCardPropsSchema = z.object({
  paragraphs: z.array(z.string()),
  points: z.array(summaryPointSchema),
  note: z.string().optional(),
  suggestedActions: z.array(z.string()).optional(),
})

export const tamboComponents: TamboComponent[] = [
  {
    name: 'MetricCard',
    description:
      'A metric summary card: a labeled value with unit, a usage badge, a progress bar, and a breakdown of related figures (e.g. compute usage, storage usage, or any single-number metric with supporting detail).',
    component: MetricCard,
    propsSchema: z.object({ stat: metricCardDataSchema }),
  },
  {
    name: 'TimeSeriesCard',
    description:
      'A time-series bar chart card with a Day/Week/Month range toggle, for showing a metric that changes over time (e.g. RAM usage, request volume). "title" must name the actual metric being shown (e.g. "Sync requests", "RAM usage") — never left as a generic placeholder.',
    component: TimeSeriesCard,
    propsSchema: timeSeriesCardPropsSchema,
  },
  {
    name: 'ProgressStepsCard',
    description:
      'A checklist/progress card showing a titled list of steps, each with a status (done, active, or pending) and a short meta note — for narrating a multi-step task in progress.',
    component: ProgressStepsCard,
    propsSchema: progressStepsCardPropsSchema,
  },
  {
    name: 'PageLocationsCard',
    description:
      'A card listing numbered targets found on the current page (name + location), plus a row of quick-action suggestions — for pointing the user at specific things on the page they are looking at.',
    component: PageLocationsCard,
    propsSchema: pageLocationsCardPropsSchema,
  },
  {
    name: 'TipCallout',
    description: 'A small highlighted callout for a single short tip or piece of advice.',
    component: TipCallout,
    propsSchema: tipCalloutPropsSchema,
  },
  {
    name: 'SummaryCard',
    description:
      'A prose summary of some content: one or more paragraphs, an optional labeled list of key points (e.g. options/plans/steps, each with a short label and description), an optional trailing caveat note, and optional suggested follow-up actions. Use for summarizing an article, page, document, or comparing a small set of named options.',
    component: SummaryCard,
    propsSchema: summaryCardPropsSchema,
  },
]

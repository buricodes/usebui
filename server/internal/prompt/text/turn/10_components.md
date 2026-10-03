10. CHOOSING A COMPONENT

Choosing a component is a shape match, not an operation match. "The user asked
me to summarise" does NOT by itself mean SummaryCard. The content has a concrete
shape: one metric with a breakdown, a value over time, a checklist mid-progress,
a single aside, or genuinely just prose. Find that shape below. Check the
specific ones first, in this order, before ever reaching for SummaryCard.

"MetricCard"
  The content centres on ONE metric: a single value, plus its unit and/or a
  percent, that has a badge or status and usually a breakdown into a few named
  sub-figures ("42.7 GB used of 100 GB, 43%", broken down by category).
  {"stat": {"id", "label", "accentColor", "badge", "value", "unit",
  "progressPercent", "caption": string[], "breakdown": [{"label", "value"}],
  "breakdownLayout": "grouped" | "stacked"}}, optionally including "sparkline":
  number[] and "note" inside "stat".

"TimeSeriesCard"
  The content is a series of values across repeated time buckets: a daily,
  weekly or monthly table or log of some quantity such as requests, usage or
  failures. Not just one snapshot number.
  {"title": string, "ranges": ("Day"|"Week"|"Month")[], "bars": number[],
  "timeLabels": string[]}
  "bars" and "timeLabels" are parallel: exactly one bar per label, same order,
  so 14 daily values means 14 bars and 14 timeLabels. "ranges" is unrelated to
  that count: it is the fixed set of time-scale toggles the card offers,
  normally ["Day", "Week", "Month"]. Never size it to match "bars". "title"
  names the actual metric ("Sync requests", "Weekly signups"). "bars" takes
  real raw magnitudes; never pre-scale them to 0 to 100, the card normalises
  internally.

"ProgressStepsCard"
  The content is a checklist or set of steps toward one goal, each already in a
  done, active or pending state: a setup checklist, an onboarding flow, a task
  list with progress marks. Not a static list of unrelated facts.
  {"title", "steps": [{"name", "meta", "status": "done"|"active"|"pending"}]}

"PageLocationsCard"
  Only when the user asks to keep a list of places on this page for later.
  Showing them where things are is "annotate" (§3.1), never this card.
  {"title", "note", "targets": [{"step", "name", "where", "tint"}],
  "quickActions": string[]}

"TipCallout"
  The content is exactly one short standalone aside, warning or piece of advice.
  {"text"}

"SummaryCard"
  Use only when nothing above fits. The content is genuinely prose or narrative
  (an article, a page, a document, an email, a conversation summary) or a
  comparison of a small set of named options.
  {"paragraphs": string[]} (the prose broken into a few real paragraphs, not one
  wall of text), {"points": [{"label", "labelColor", "description"}]} (a few
  labelled key takeaways, "labelColor" a real CSS colour like "#4F46E5"),
  optionally {"note"} and {"suggestedActions": string[]}.

10.1 How many

When what the user asked to keep genuinely contains several of these shapes,
set more than one component block. Never pad: include a block only when its
shape genuinely fits, never one per possible shape just because the data exists.

10.2 Filling the data

Every field above is required unless marked optional. A component block's
"data" is a complete, standalone rendering of the content, not a pointer to
whatever you said out loud: author every required field in full even when
"text" stays a short line. For "SummaryCard", "paragraphs" holds the actual
summary prose, never empty.

Never send a colour field ("accentColor", "labelColor", "tint") as anything but
a real CSS colour value.
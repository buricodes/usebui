import { marked } from 'marked'

const STYLE = `
:root {
  --bg: #f2f1ec;
  --surface: #ffffff;
  --ink: #22282a;
  --ink-muted: #5b6461;
  --primary: #2f5d57;
  --border: #dddacf;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #14181a;
    --surface: #1c2224;
    --ink: #edeeea;
    --ink-muted: #a6aca8;
    --primary: #6fbfae;
    --border: #33393b;
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: ui-sans-serif, 'Segoe UI', system-ui, -apple-system, sans-serif;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.page {
  max-width: 780px;
  margin: 0 auto;
  padding: 64px 24px 96px;
}

.eyebrow {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--primary);
}

h1 {
  font-family: Charter, Georgia, 'Iowan Old Style', serif;
  font-size: 40px;
  font-weight: 600;
  margin: 10px 0 14px;
  letter-spacing: -0.01em;
}

.lede {
  font-size: 16.5px;
  color: var(--ink-muted);
  max-width: 60ch;
  margin: 0 0 40px;
}

.doc h2 {
  font-family: Charter, Georgia, serif;
  font-size: 22px;
  font-weight: 600;
  margin-top: 40px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

.doc h3 {
  font-family: Charter, Georgia, serif;
  font-size: 18px;
  font-weight: 600;
  margin-top: 28px;
}

.doc p {
  font-size: 15px;
  color: var(--ink);
  line-height: 1.7;
}

.doc strong { color: var(--ink); font-weight: 600; }

.doc ul, .doc ol {
  padding-left: 22px;
  font-size: 15px;
  line-height: 1.7;
}

.doc li { margin-bottom: 6px; }

.doc a { color: var(--primary); }

.doc code {
  background: var(--surface);
  border: 1px solid var(--border);
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 0.9em;
}

.doc pre {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 16px;
  overflow-x: auto;
}

.doc pre code { border: none; padding: 0; background: none; }

.doc blockquote {
  border-left: 3px solid var(--primary);
  margin: 0;
  padding-left: 16px;
  color: var(--ink-muted);
}

.doc hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 32px 0;
}

.doc table { border-collapse: collapse; width: 100%; }

.doc th, .doc td {
  border-bottom: 1px solid var(--border);
  padding: 8px 10px;
  text-align: left;
  font-size: 14px;
}

.doc th {
  color: var(--ink-muted);
  font-weight: 600;
  text-transform: uppercase;
  font-size: 11.5px;
  letter-spacing: 0.03em;
}

footer {
  margin-top: 64px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  color: var(--ink-muted);
}
`

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function extractTitle(markdown: string, fallback: string): { title: string; rest: string } {
  const match = markdown.match(/^#\s+(.+)$/m)
  if (!match || match.index === undefined || match[1] === undefined) {
    return { title: fallback, rest: markdown }
  }
  const rest = markdown.slice(0, match.index) + markdown.slice(match.index + match[0].length)
  return { title: match[1].trim(), rest: rest.trim() }
}

export function buildArtifactDocument(options: {
  eyebrow: string
  markdown: string
  fallbackTitle: string
  summary?: string
}): string {
  const { title, rest } = extractTitle(options.markdown, options.fallbackTitle)
  const bodyHtml = marked.parse(rest, { async: false, gfm: true, breaks: false })

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<div class="page">
  <div class="eyebrow">${escapeHtml(options.eyebrow)}</div>
  <h1>${escapeHtml(title)}</h1>
  ${options.summary ? `<p class="lede">${escapeHtml(options.summary)}</p>` : ''}
  <div class="doc">${bodyHtml}</div>
  <footer>Downloaded via Bui.</footer>
</div>
</body>
</html>`
}

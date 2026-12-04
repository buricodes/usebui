import { useState } from 'react'
import type { ReactNode } from 'react'

import { openWelcomePage } from '@/services/consent/consent'

import { Button, Text } from '../kit'
import { RememberedView } from './RememberedView'
import type { RememberedProps } from './RememberedView'

export type SettingsProps = RememberedProps & { talkKeys: string[] }

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col pt-6 first:pt-0">
      <Text variant="label" tone="faint">
        {label}
      </Text>
      {children}
    </div>
  )
}

function Row({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-solid border-white/8 py-3.5 last:border-b-0">
      <span className="flex flex-col gap-0.5">
        <Text variant="subtitle" tone="strong" className="font-normal">
          {title}
        </Text>
        {detail && (
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        )}
      </span>
      {children}
    </div>
  )
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex gap-1">
      {keys.map((key, index) => (
        <span
          key={index}
          className="rounded-md border border-solid border-white/10 bg-white/8 px-2 py-0.5"
        >
          <Text variant="meta" tone="body">
            {key}
          </Text>
        </span>
      ))}
    </span>
  )
}

export function SettingsView(props: SettingsProps) {
  const [remembered, setRemembered] = useState(false)
  if (remembered) return <RememberedView {...props} onBack={() => setRemembered(false)} />
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pt-5 pb-3">
      <Section label="Voice">
        <Row
          title="Microphone and permissions"
          detail="Set up the microphone or check what Bui may do"
        >
          <Button variant="outline" onClick={openWelcomePage}>
            Open setup
          </Button>
        </Row>
      </Section>
      <Section label="Shortcuts">
        <Row title="Hold to talk to Bui">
          <Keys keys={props.talkKeys} />
        </Row>
        <Row title="Open this panel">
          <Keys keys={['Space', 'Space']} />
        </Row>
        <Row title="Stop Bui">
          <Keys keys={['esc']} />
        </Row>
      </Section>
      <Section label="Memory">
        <Row title="What Bui remembers" detail="See and forget what Bui keeps about you">
          <Button variant="outline" onClick={() => setRemembered(true)}>
            Open
          </Button>
        </Row>
      </Section>
    </div>
  )
}

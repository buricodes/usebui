import { deviceOf } from '@/lib/device'

const PRIVACY_URL = 'https://usebui.com/privacy'
const SIGN_IN_URL = 'https://usebui.com/sign-in'

const SENT = [
  'The page you ask about: its text, address and the values in its fields. Never passwords, card numbers or one-time codes.',
  'Sometimes a screenshot of that page, when Bui needs to see it to point or draw.',
  'Your voice, only while you are talking to Bui, and your conversation with Bui.',
  'Other pages of the same site, which Bui may open in background tabs with your signed-in session to find an answer, and a web search when the site does not say.',
]

function talkKeys(): string {
  switch (deviceOf(navigator.userAgent)) {
    case 'windows':
      return 'Windows key + Control'
    case 'linux':
      return 'Super key + Control'
    case 'chromeos':
      return 'Search key + Control'
    default:
      return 'Command + Control'
  }
}

export function Disclosure({ onAgree }: { onAgree: () => void }) {
  return (
    <section className="flex flex-col gap-3 text-sm">
      <h2 className="text-base font-semibold">Before you start: what Bui uses</h2>
      <p>Bui only sends something when you talk or type to it. Then it sends:</p>
      <ul className="list-disc space-y-1 pl-5">
        {SENT.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p>
        This goes to Bui&apos;s servers and the AI and speech services Bui uses, only to answer you.
        It is never sold or used for ads. Things you ask Bui to remember stay in your account until
        you delete them.
      </p>
      <div className="flex items-center gap-4">
        <button className="rounded-md bg-black px-3 py-1.5 text-white" onClick={onAgree}>
          Agree and continue
        </button>
        <a className="underline" href={PRIVACY_URL} target="_blank" rel="noreferrer">
          Privacy policy
        </a>
      </div>
    </section>
  )
}

export function HowToUse() {
  const shortcuts = [
    ['Talk to Bui', `hold ${talkKeys()} while you talk`],
    ['Point at something while talking', 'hold Shift and point or circle'],
    ['Open or close the panel', 'tap Space twice, outside a text field'],
    ['Close the panel or clear drawings', 'Escape'],
  ]
  return (
    <section className="flex flex-col gap-3 text-sm">
      <h2 className="text-base font-semibold">How to use Bui</h2>
      <p>
        <a className="underline" href={SIGN_IN_URL} target="_blank" rel="noreferrer">
          Sign in at usebui.com
        </a>
        , then on any page:
      </p>
      <ul className="space-y-1">
        {shortcuts.map(([what, keys]) => (
          <li key={what}>
            <span className="font-medium">{what}:</span> {keys}
          </li>
        ))}
      </ul>
    </section>
  )
}

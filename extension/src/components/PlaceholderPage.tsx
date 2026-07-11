type PlaceholderPageProps = {
  title: string
  fullHeight?: boolean
}

export function PlaceholderPage({ title, fullHeight = false }: PlaceholderPageProps) {
  return (
    <div
      className={`bg-background text-foreground flex w-full flex-col items-center justify-center gap-2 p-6 ${fullHeight ? 'h-screen' : 'min-h-screen'}`}
    >
      <img src="/icons/icon-48.png" alt="Bui" className="h-10 w-10" />
      <h1 className="text-lg font-semibold">{title}</h1>
    </div>
  )
}

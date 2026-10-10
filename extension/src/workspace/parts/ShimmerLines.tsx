export function ShimmerLines({ widths, height = 'h-3' }: { widths: string[]; height?: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      {widths.map((width, index) => (
        <div key={index} className={`bui-shimmer rounded-full ${height} ${width}`} />
      ))}
    </div>
  )
}

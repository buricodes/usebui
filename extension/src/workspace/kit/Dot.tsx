type DotProps = {
  colour?: string
  size?: number
  blink?: boolean
  hollow?: boolean
}

export function Dot({ colour = '#F5D33F', size = 7, blink, hollow }: DotProps) {
  const style = hollow
    ? { width: size, height: size, border: '1.5px solid rgba(255,255,255,.3)' }
    : { width: size, height: size, background: colour }
  return (
    <span
      aria-hidden
      className={`box-border flex-none rounded-full ${blink ? 'bui-blink-slow' : ''}`}
      style={style}
    />
  )
}

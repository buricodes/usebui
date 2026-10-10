import { Text } from '../kit'

type AvatarProps = { name: string; colour: string; size: number; imageUrl?: string }

export function Avatar({ name, colour, size, imageUrl }: AvatarProps) {
  const box = { width: size, height: size }
  if (imageUrl)
    return <img src={imageUrl} alt="" style={box} className="flex-none rounded-full object-cover" />
  return (
    <Text
      variant="meta"
      tone="ink"
      className="grid flex-none place-items-center rounded-full font-medium"
      style={{ ...box, background: colour }}
    >
      {name.charAt(0).toUpperCase()}
    </Text>
  )
}

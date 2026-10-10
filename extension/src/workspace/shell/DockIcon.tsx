import { extensionAssetUrl } from '@/lib/extensionAsset'

import { Button } from '../kit'

type DockIconProps = { busy: boolean; onRestore: () => void }

export function DockIcon({ busy, onRestore }: DockIconProps) {
  return (
    <Button
      variant="bare"
      onClick={onRestore}
      className="bui-dock-icon"
      aria-label={busy ? 'Open Bui, still writing' : 'Open Bui'}
      title={busy ? 'Bui is still writing. Click to open' : 'Open Bui'}
    >
      <img src={extensionAssetUrl('icons/icon-128.png')} alt="" draggable={false} />
      {busy && <span className="bui-dock-busy" />}
    </Button>
  )
}

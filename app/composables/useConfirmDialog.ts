import { ConfirmDialog } from '#components'

export interface ConfirmDialogOptions {
  title: string
  description?: string
  confirmLabel?: string
  danger?: boolean
}

export const useConfirmDialog = () => {
  const overlay = useOverlay()
  return (options: ConfirmDialogOptions): Promise<boolean> =>
    overlay.create(ConfirmDialog, { destroyOnClose: true, props: options }).open().then(Boolean)
}

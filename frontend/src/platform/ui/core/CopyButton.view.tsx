import { ClipboardDocumentIcon } from '@heroicons/react/20/solid'

import { IconButton, type IconButtonProps } from './Button.view'
import { useToast } from '../feedback/toast.hook'
import { UI_TEXT } from '../ui.messages'

type CopyButtonProps = Omit<IconButtonProps, 'icon' | 'onClick'> & {
  /** Text put on the clipboard. */
  value: string
}

/** Copies `value` and confirms with a toast; when the browser refuses, says how to copy by hand. */
export function CopyButton({ value, size = 'sm', ...rest }: CopyButtonProps) {
  const toast = useToast()
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(UI_TEXT.copied)
    } catch {
      toast.error(UI_TEXT.copyFailed)
    }
  }
  return <IconButton icon={ClipboardDocumentIcon} size={size} onClick={() => void copy()} {...rest} />
}

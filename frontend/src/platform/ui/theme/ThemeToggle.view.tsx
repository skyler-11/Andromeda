import { ComputerDesktopIcon, MoonIcon, SunIcon } from '@heroicons/react/24/outline'

import { Dropdown } from '@/platform/ui/core/Dropdown.view'
import { UI_TEXT } from '@/platform/ui/ui.messages'

import { THEME_MODES } from './theme'
import { useTheme } from './theme.hook'

const icons = { light: SunIcon, dark: MoonIcon, system: ComputerDesktopIcon }

export function ThemeToggle() {
  const { mode, resolved, setMode } = useTheme()
  const Current = icons[mode === 'system' ? 'system' : resolved]
  return (
    <Dropdown
      iconOnly
      ariaLabel={`${UI_TEXT.theme}: ${UI_TEXT.themeModes[mode]}`}
      trigger={<Current className="size-5" />}
      items={THEME_MODES.map((option) => ({
        label: UI_TEXT.themeModes[option],
        icon: icons[option],
        selected: option === mode,
        onSelect: () => setMode(option),
      }))}
    />
  )
}

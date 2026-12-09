import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react'
import {
  Bars3BottomLeftIcon,
  Bars4Icon,
  ComputerDesktopIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
  SwatchIcon,
  ViewColumnsIcon,
  WindowIcon,
} from '@heroicons/react/24/outline'
import { useEffect, useId, useState } from 'react'

import { cn, Field, Input, Tooltip } from '@/platform/ui'
import { iconButtonClasses } from '@/platform/ui/core/button.styles'
import { OptionTiles } from '@/platform/ui/forms/OptionTiles.view'
import { normalizeHex } from '@/platform/ui/theme/color'
import { ACCENT_PALETTES, brandColours, CUSTOM_ACCENT } from '@/platform/ui/theme/accent'

import type { DensityMode, LayoutMode, Preferences } from './preferences.api'
import { usePreferences } from './preferences.hook'
import { PREFERENCES_TEXT as TEXT } from './preferences.messages'

const DEFAULT_CUSTOM = '#5b5bd6'
const BRAND = 'brand'
// Saving waits for the colour picker to settle instead of sending every step of a drag.
const CUSTOM_SAVE_DELAY_MS = 400

function Swatch({ color, gradient, className }: { color?: string; gradient?: readonly [string, string]; className?: string }) {
  const background = gradient?.every(Boolean) ? { backgroundImage: `linear-gradient(135deg, ${gradient[0]}, ${gradient[1]})` } : color ? { backgroundColor: color } : undefined
  return (
    <span
      aria-hidden="true"
      // A runtime colour: set through the CSSOM (React's style prop), which the CSP allows.
      style={background}
      className={cn('size-6 rounded-full ring-1 ring-black/10 dark:ring-white/20', className)}
    />
  )
}

function CustomAccent({ saved, onSave }: { saved: string; onSave: (hex: string) => void }) {
  const [draft, setDraft] = useState(saved)
  const valid = normalizeHex(draft)
  const pickerId = useId()

  useEffect(() => {
    if (!valid || valid === saved) return
    const timer = window.setTimeout(() => onSave(valid), CUSTOM_SAVE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [valid, saved, onSave])

  return (
    <div className="flex items-end gap-3">
      <input
        id={pickerId}
        type="color"
        aria-label={TEXT.pickColour}
        value={valid ?? saved}
        onChange={(event) => setDraft(event.target.value)}
        className="h-9 w-12 shrink-0 cursor-pointer rounded-sm border border-border-strong bg-surface p-1"
      />
      <Field label={TEXT.customColour} hint={TEXT.customHint} error={valid ? undefined : TEXT.invalidColour} className="flex-1">
        <Input value={draft} maxLength={7} spellCheck={false} autoComplete="off" onChange={(event) => setDraft(event.target.value)} />
      </Field>
    </div>
  )
}

function AdjustedNote({ light, dark }: { light: string; dark: string }) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-accent-hairline bg-accent-quiet px-3 py-2.5 text-sm">
      <SparklesIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
      <div>
        <p className="font-semibold text-fg">{TEXT.adjusted}</p>
        <p className="flex flex-wrap items-center gap-1.5 text-fg-muted">
          <Swatch color={light} className="size-3.5" />
          <Swatch color={dark} className="size-3.5" />
          {TEXT.adjustedDetail(light, dark)}
        </p>
      </div>
    </div>
  )
}

/** Theme, accent, navigation layout and density; every change applies at once and saves to the account. */
export function PersonalizeForm() {
  const { preferences, accent, update, saving } = usePreferences()
  const selectedAccent = preferences.accent === CUSTOM_ACCENT || ACCENT_PALETTES.some((p) => p.id === preferences.accent) ? (preferences.accent ?? BRAND) : BRAND
  const customHex = normalizeHex(preferences.customAccent ?? '') ?? DEFAULT_CUSTOM

  function chooseAccent(value: string) {
    if (value === BRAND) update({ accent: null })
    else if (value === CUSTOM_ACCENT) update({ accent: CUSTOM_ACCENT, customAccent: customHex })
    else update({ accent: value })
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-fg">{TEXT.title}</h2>
        <p className="text-sm text-fg-muted">{TEXT.description}</p>
      </div>
      <OptionTiles
        legend={TEXT.theme}
        name="theme"
        value={preferences.theme}
        onChange={(theme) => update({ theme: theme as Preferences['theme'] })}
        options={[
          { value: 'light', label: TEXT.themes.light, icon: SunIcon },
          { value: 'dark', label: TEXT.themes.dark, icon: MoonIcon },
          { value: 'system', label: TEXT.themes.system, icon: ComputerDesktopIcon },
        ]}
      />
      <OptionTiles
        legend={TEXT.accent}
        name="accent"
        columns={4}
        value={selectedAccent}
        onChange={chooseAccent}
        options={[
          {
            value: BRAND,
            label: TEXT.brand,
            // The brand's own colours, captured before any personal accent replaced them.
            visual: <Swatch gradient={[brandColours().secondary, brandColours().primary]} className="bg-secondary-700" />,
          },
          ...ACCENT_PALETTES.map((palette) => ({ value: palette.id, label: TEXT.palettes[palette.id], visual: <Swatch color={palette.base} /> })),
          {
            value: CUSTOM_ACCENT,
            label: TEXT.custom,
            visual: <Swatch color={preferences.customAccent ? customHex : undefined} className={preferences.customAccent ? undefined : 'bg-conic from-danger-500 via-success-500 to-info-500'} />,
          },
        ]}
      />
      {selectedAccent === CUSTOM_ACCENT && (
        <div className="space-y-3">
          <CustomAccent key={customHex} saved={customHex} onSave={(hex) => update({ accent: CUSTOM_ACCENT, customAccent: hex })} />
          {accent?.adjusted && <AdjustedNote light={accent.light.action} dark={accent.dark.action} />}
        </div>
      )}
      <OptionTiles
        legend={TEXT.layout}
        name="layout"
        columns={2}
        value={preferences.layout}
        onChange={(layout) => update({ layout: layout as LayoutMode })}
        options={[
          { value: 'sidebar', label: TEXT.layouts.sidebar, icon: ViewColumnsIcon },
          { value: 'top', label: TEXT.layouts.top, icon: WindowIcon },
        ]}
      />
      <OptionTiles
        legend={TEXT.density}
        name="density"
        columns={2}
        value={preferences.density}
        onChange={(density) => update({ density: density as DensityMode })}
        options={[
          { value: 'comfortable', label: TEXT.densities.comfortable, icon: Bars4Icon },
          { value: 'compact', label: TEXT.densities.compact, icon: Bars3BottomLeftIcon },
        ]}
      />
      <p role="status" className="min-h-5 text-xs text-fg-muted">
        {saving ? TEXT.saving : ''}
      </p>
    </div>
  )
}

/** Top-bar button that opens the Personalize panel. */
export function PersonalizeMenu() {
  return (
    <Popover>
      {({ open }) => (
        <>
          {/* The hint is hidden while the panel is open; it would peek out behind it. */}
          <Tooltip content={TEXT.open} placement="bottom" decorative className={open ? 'hidden' : undefined}>
            <PopoverButton aria-label={TEXT.open} className={iconButtonClasses({ variant: 'ghost', size: 'sm' })}>
              <SwatchIcon aria-hidden="true" className="size-5" />
            </PopoverButton>
          </Tooltip>
          <PopoverPanel
            transition
            anchor="bottom end"
            aria-label={TEXT.title}
            className="z-50 max-h-[calc(100dvh-5rem)] w-[23rem] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-border p-5 text-fg shadow-float surface-glass motion-pop [--anchor-gap:8px] focus:outline-none"
          >
            <PersonalizeForm />
          </PopoverPanel>
        </>
      )}
    </Popover>
  )
}
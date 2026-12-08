import { useCallback, useEffect, useState } from 'react'

import { appStorageKey, readStorage, writeStorage } from '@/platform/ui/storage'

export const SIDEBAR_STORAGE_KEY = appStorageKey('sidebar-collapsed')
export const SECTIONS_STORAGE_KEY = appStorageKey('sidebar-closed-sections')

/** Desktop sidebar collapse state, remembered across visits. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => readStorage(SIDEBAR_STORAGE_KEY) === 'true')
  useEffect(() => {
    writeStorage(SIDEBAR_STORAGE_KEY, String(collapsed))
  }, [collapsed])
  const toggle = useCallback(() => setCollapsed((current) => !current), [])
  return [collapsed, toggle]
}

function readClosedSections(): string[] {
  try {
    const parsed: unknown = JSON.parse(readStorage(SECTIONS_STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : []
  } catch {
    return []
  }
}

/** Which sidebar sections the user folded away, remembered across visits. */
export function useClosedSections(): [ReadonlySet<string>, (section: string) => void] {
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(readClosedSections()))
  useEffect(() => {
    writeStorage(SECTIONS_STORAGE_KEY, JSON.stringify([...closed]))
  }, [closed])
  const toggle = useCallback((section: string) => {
    setClosed((current) => {
      const next = new Set(current)
      if (!next.delete(section)) next.add(section)
      return next
    })
  }, [])
  return [closed, toggle]
}

/** True once the window has scrolled, for the top bar's shadow. */
export function useScrolled(threshold = 4): boolean {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return scrolled
}

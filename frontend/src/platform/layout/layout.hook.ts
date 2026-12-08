import { useCallback, useEffect, useState } from 'react'

import { appStorageKey, readStorage, writeStorage } from '@/platform/ui/storage'

export const SIDEBAR_STORAGE_KEY = appStorageKey('sidebar-collapsed')

/** Desktop sidebar collapse state, remembered across visits. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => readStorage(SIDEBAR_STORAGE_KEY) === 'true')
  useEffect(() => {
    writeStorage(SIDEBAR_STORAGE_KEY, String(collapsed))
  }, [collapsed])
  const toggle = useCallback(() => setCollapsed((current) => !current), [])
  return [collapsed, toggle]
}

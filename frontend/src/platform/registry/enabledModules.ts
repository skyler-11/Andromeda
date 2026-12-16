import { createContext, useContext } from 'react'

/**
 * Names of the optional modules the backend reports as enabled (`/api/v1/meta`). Lets a feature
 * offer an entry point into a module, such as an "Import from Excel" button, only when it exists.
 */
export const EnabledModulesContext = createContext<readonly string[]>([])

export function useModuleEnabled(name: string): boolean {
  return useContext(EnabledModulesContext).includes(name)
}

import type { ComponentType } from 'react'

/** Any icon component that accepts a class name, such as those from `@heroicons/react`. */
export type IconComponent = ComponentType<{ className?: string }>

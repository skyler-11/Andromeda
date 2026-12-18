// The design system. Screens in the platform, modules and features build from these exports.
export { cn } from './cn'
export type { IconComponent } from './icon'
export { UI_TEXT } from './ui.messages'
export { UiProvider } from './UiProvider.view'

export { ThemeProvider } from './theme/ThemeProvider.view'
export { ThemeToggle } from './theme/ThemeToggle.view'
export { useTheme, type ThemeState } from './theme/theme.hook'
export { THEME_MODES, type ResolvedTheme, type ThemeMode } from './theme/theme'
export { ACCENT_PALETTES, applyAccent, CUSTOM_ACCENT, deriveAccent, resolveAccent, type DerivedAccent } from './theme/accent'
export { contrast, normalizeHex } from './theme/color'
export { PAGE_GUTTERS, PAGE_WIDTH } from './layout.styles'
export { prefersReducedMotion, STAGGER_CAP, staggerStyle, watchPageVisibility } from './motion'
export { useCountUp, useFirstReveal } from './motion.hook'

export { Alert, type AlertProps, type AlertTone } from './core/Alert.view'
export { Badge, type BadgeProps } from './core/Badge.view'
export { Button, ButtonLink, IconButton, type ButtonLinkProps, type ButtonProps, type IconButtonProps } from './core/Button.view'
export { buttonClasses, type ButtonSize, type ButtonVariant } from './core/button.styles'
export { BrandMark } from './core/BrandMark.view'
export { initials } from './core/initials'
export { Card, CardBody, CardFooter, CardHeader } from './core/Card.view'
export { CopyButton } from './core/CopyButton.view'
export { cardClasses } from './core/card.styles'
export { Dropdown, type DropdownItem } from './core/Dropdown.view'
export { menuItemClasses, menuPanelClasses } from './core/menu.styles'
export { EmptyState } from './core/EmptyState.view'
export { ErrorReference } from './core/ErrorReference.view'
export { IconTile } from './core/IconTile.view'
export { Modal, type ModalProps } from './core/Modal.view'
export { PageHeader } from './core/PageHeader.view'
export { Skeleton } from './core/Skeleton.view'
export { Spinner } from './core/Spinner.view'
export { Tabs, type TabItem } from './core/Tabs.view'
export { Tooltip } from './core/Tooltip.view'
export { tintClass, noticeClasses, type Tint, type Tone } from './core/tone'

export { Checkbox, RadioGroup, type CheckboxProps, type RadioOption } from './forms/Choice.view'
export { Field } from './forms/Field.view'
export { DateInput, Input, Textarea, type DateInputProps, type InputProps, type TextareaProps } from './forms/Input.view'
export { SearchInput, type SearchInputProps } from './forms/SearchInput.view'
export { Select, type SelectOption, type SelectProps } from './forms/Select.view'
export { Switch } from './forms/Switch.view'
export { OptionTiles, type OptionTile } from './forms/OptionTiles.view'

export { ConfirmDialog, ConfirmProvider, type ConfirmDialogProps } from './feedback/ConfirmDialog.view'
export { useConfirm, type Confirm, type ConfirmOptions } from './feedback/confirm.hook'
export { ErrorBoundary, type ErrorFallbackProps } from './feedback/ErrorBoundary.view'
export { SessionExpiryWarning } from './feedback/SessionExpiryWarning.view'
export { ToastProvider } from './feedback/ToastProvider.view'
export { useToast, type ToastApi, type ToastOptions, type ToastTone } from './feedback/toast.hook'

export { Breadcrumb, type BreadcrumbItem } from './data-display/Breadcrumb.view'
export { CountSummary } from './data-display/CountSummary.view'
export { Stepper } from './data-display/Stepper.view'
export { DataTable, type Column, type DataTableProps, type SortDirection, type SortState } from './data-display/DataTable.view'
export type { RowAction } from './data-display/RowActions.view'
export { Pagination } from './data-display/Pagination.view'

export {
  AreaChart,
  BarChart,
  DonutChart,
  LineChart,
  type BarChartProps,
  type DonutChartProps,
  type LineChartProps,
} from './charts/Charts.view'
export type { ChartSeries } from './charts/chart.config'

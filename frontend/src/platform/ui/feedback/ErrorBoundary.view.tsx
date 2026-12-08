import { Component, type ErrorInfo, type ReactNode } from 'react'

export type ErrorFallbackProps = { error: Error; reset: () => void }

type ErrorBoundaryProps = {
  children: ReactNode
  fallback: (props: ErrorFallbackProps) => ReactNode
  /** When this value changes (e.g. the route path), a shown error is cleared. */
  resetKey?: unknown
  onError?: (error: Error, info: ErrorInfo) => void
}

type ErrorBoundaryState = { error: Error | null }

/** Contains a rendering failure to one part of the screen. Class-based: React has no hook for this. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info)
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.reset()
  }

  reset = () => {
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    return error ? this.props.fallback({ error, reset: this.reset }) : this.props.children
  }
}

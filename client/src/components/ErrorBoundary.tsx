import { Component, type ErrorInfo, type ReactNode } from 'react'

type ErrorBoundaryProps = {
  children: ReactNode
}

type ErrorBoundaryState = {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('QuickQuote UI error boundary caught an error.', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="customer-loading" role="alert" style={{ flexDirection: 'column', gap: '1rem', textAlign: 'center', padding: '2rem' }}>
          <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            QuickQuote ran into an unexpected display error. Reloading usually fixes it.
          </p>
          <button
            className="button button-primary"
            type="button"
            onClick={() => window.location.reload()}
          >
            Reload QuickQuote
          </button>
        </main>
      )
    }

    return this.props.children
  }
}

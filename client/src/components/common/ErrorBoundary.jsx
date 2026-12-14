import { Component } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button.jsx';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage:
        import.meta.env.DEV && error?.message
          ? error.message
          : 'An unexpected interface error occurred. Please reload or return home.',
    };
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env.DEV) {
      console.error('CampusX ErrorBoundary caught:', error, errorInfo);
    }
  }

  componentDidUpdate(prevProps) {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      this.props.resetKey !== prevProps.resetKey
    ) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className={
            this.props.inline
              ? 'flex min-h-[50vh] items-center justify-center px-4 py-10'
              : 'flex min-h-screen items-center justify-center bg-background px-4 py-12'
          }
        >
          <div className="cx-glass w-full max-w-md rounded-2xl p-6 text-center shadow-card sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-outline bg-background text-primary">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-xl font-bold text-on-surface">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-secondary-text">{this.state.errorMessage}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  this.handleReset();
                  if (typeof window !== 'undefined') {
                    window.location.reload();
                  }
                }}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reload Page
              </Button>
              <a
                href="/"
                onClick={this.handleReset}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-secondary/90"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                Return Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

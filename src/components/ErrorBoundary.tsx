import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Something unexpected happened.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-paper text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full border-t-2 border-ink pt-5">
            <h1 className="font-serif text-2xl font-medium text-ink">
              Something went sideways.
            </h1>
            <p className="mt-2 text-[15px] text-muted leading-relaxed">
              We ran into a problem loading this page. Try refreshing to pick up
              where you left off.
            </p>
            {this.state.message && (
              <p className="mt-3 text-xs text-muted border-t border-rule pt-3 break-words">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta-dark text-paper-light text-sm font-medium rounded-[3px] transition-colors cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

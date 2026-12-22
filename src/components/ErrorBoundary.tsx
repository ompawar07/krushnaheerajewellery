import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8F5EE] px-4 text-[#171410]">
          <div className="max-w-md border border-[#D8CFC0] bg-white p-8 text-center">
            <h1 className="font-display text-3xl font-semibold">Something went wrong</h1>
            <p className="mt-3 text-sm text-[#5C5449]">
              Please refresh the page to continue browsing KrushnaHeera Jewellery.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Zain Al Nojoom ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error) friendly = parsed.error;
      } catch {
        // plain error message
      }
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="max-w-md w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6">
            <h1 className="font-display text-2xl font-bold uppercase tracking-wide">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[var(--ink-2)]">
              Your saved offline records remain safe on this device. Reload the page to continue.
            </p>
            <p className="mt-3 rounded border border-[var(--line)] bg-[var(--surface-2)] p-3 font-mono-tab text-xs break-words text-[var(--bad)]">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-md bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:opacity-90 cursor-pointer"
            >
              Reload Zain Al Nojoom
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

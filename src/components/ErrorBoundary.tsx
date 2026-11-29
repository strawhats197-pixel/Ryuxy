import React from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--rx-bg,#0B0D14)] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[var(--rx-surface,#151926)]/90 border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-3 text-[var(--rx-secondary,#EC4899)]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-white">Something interrupted Ryuxy</h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed break-words">
              {this.state.message.startsWith('{')
                ? 'A cloud permission or sync error occurred. Please verify your sign-in session and try again.'
                : this.state.message}
            </p>
            <button
              onClick={() => {
                this.setState({hasError: false, message: ''});
                window.location.reload();
              }}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl bg-[var(--rx-accent,#7C3AED)] hover:bg-[var(--rx-accent-hover,#6D28D9)] text-white font-medium text-sm transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

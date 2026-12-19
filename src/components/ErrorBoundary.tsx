import React from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface Props {
  children: React.ReactNode;
  compact?: boolean;
  label?: string;
  resetKey?: string | number;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({hasError: false, message: ''});
    }
  }

  private handleRetry = () => {
    this.setState({hasError: false, message: ''});
  };

  private handleReload = () => {
    this.setState({hasError: false, message: ''});
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const displayMessage = this.state.message.startsWith('{')
        ? 'A cloud permission or sync error occurred. Please verify your sign-in session and try again.'
        : this.state.message;

      if (this.props.compact) {
        const heading = this.props.label
          ? `${this.props.label} hit an error`
          : 'This view hit an error';
        return (
          <div className="w-full flex items-center justify-center p-4 py-8">
            <div className="w-full max-w-md rounded-2xl bg-[var(--rx-surface,#151926)]/95 border border-white/10 p-5 space-y-3.5 shadow-xl">
              <div className="flex items-center gap-2.5 text-[var(--rx-secondary,#EC4899)]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-base font-semibold text-white">{heading}</h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed break-words">
                {displayMessage}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="min-h-[40px] flex-1 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--rx-accent,#7C3AED)] hover:bg-[var(--rx-accent-hover,#6D28D9)] text-white font-medium text-sm transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="min-h-[40px] px-4 inline-flex items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 font-medium text-sm transition-colors"
                >
                  Reload App
                </button>
              </div>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-[var(--rx-bg,#0B0D14)] text-slate-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[var(--rx-surface,#151926)]/90 border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-3 text-[var(--rx-secondary,#EC4899)]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-white">Something interrupted Ryuxy</h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed break-words">{displayMessage}</p>
            <button
              type="button"
              onClick={this.handleReload}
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

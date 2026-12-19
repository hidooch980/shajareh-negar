import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'خطای غیرمنتظره در اجرای برنامه رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ShajarehNegar ErrorBoundary]', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="min-h-[100dvh] w-full flex items-center justify-center p-6 bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-ivory-50"
      >
        <div className="w-full max-w-md rounded-3xl bg-white/10 backdrop-blur-md border border-gold-400/30 p-6 text-center shadow-2xl space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-ivory-50">
              خطای موقت در نمایش صفحه
            </h1>
            <p className="text-xs text-ivory-200/80 leading-relaxed">
              اطلاعات شجره‌نامه شما در امان است. برای ادامه کار، برنامه را یک بار بارگذاری مجدد کنید.
            </p>
          </div>
          {this.state.errorMessage && (
            <div className="p-3 rounded-2xl bg-black/30 border border-white/10 text-[11px] text-rose-200 font-mono text-left dir-ltr break-words">
              {this.state.errorMessage}
            </div>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gold-500 hover:bg-gold-400 text-emerald-950 text-sm font-extrabold shadow-md transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            بارگذاری مجدد شجره‌نگار
          </button>
        </div>
      </div>
    );
  }
}

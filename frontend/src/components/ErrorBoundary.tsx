import React, { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FFF8F4] px-6">
          <div className="max-w-md w-full bg-white rounded-[22px] p-8 border border-black/5 shadow-sm text-center">
            <h2 className="text-xl font-bold text-[#242424] mb-2">Unable to load view</h2>
            <p className="text-sm text-[#686868] mb-6">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E9440A] transition-colors cursor-pointer"
            >
              Reload Swiggy Student
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

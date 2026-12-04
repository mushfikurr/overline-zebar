import React from 'react';
import { configActions, defaultConfig } from '@overline-zebar/config';
import { Button } from '../button';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  confirmReset: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null, confirmReset: false };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Widget crashed:', error, info.componentStack);
  }

  private reload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    if (!this.state.confirmReset) {
      this.setState({ confirmReset: true });
      return;
    }
    configActions.replaceConfig(defaultConfig);
    window.location.reload();
  };

  render() {
    const { error, confirmReset } = this.state;
    if (!error) {
      return this.props.children;
    }
    return (
      <div
        role="alert"
        className="bg-background text-text flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <h1 className="text-base font-semibold">
          This widget ran into a problem
        </h1>
        <p className="text-text-muted max-w-md text-sm break-words">
          {error.message}
        </p>
        <div className="flex gap-2">
          <Button onClick={this.reload}>Reload</Button>
          <Button variant="outline" onClick={this.handleReset}>
            {confirmReset
              ? 'Click again to confirm'
              : 'Reset settings and reload'}
          </Button>
        </div>
      </div>
    );
  }
}

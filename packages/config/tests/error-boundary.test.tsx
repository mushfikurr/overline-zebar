import './mocks/match-media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../../packages/ui/src/components/error-boundary/ErrorBoundary';
import { configActions } from '../src/store';
import { defaultConfig } from '../src/defaults/default-config';

afterEach(() => {
  cleanup();
});

function Bomb() {
  throw new Error('boom');
}

describe('ErrorBoundary', () => {
  it('shows a fallback alert with the error message when a child throws', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('This widget ran into a problem');
    expect(alert.textContent).toContain('boom');
  });

  it('renders children normally when nothing throws', () => {
    render(
      <ErrorBoundary>
        <div>everything is fine</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('everything is fine')).toBeTruthy();
  });

  it('requires a second click before resetting the config', () => {
    const replaceSpy = vi
      .spyOn(configActions, 'replaceConfig')
      .mockImplementation(() => {});

    try {
      render(
        <ErrorBoundary>
          <Bomb />
        </ErrorBoundary>
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Reset settings and reload' })
      );
      expect(replaceSpy).not.toHaveBeenCalled();
      expect(
        screen.getByRole('button', { name: 'Click again to confirm' })
      ).toBeTruthy();

      fireEvent.click(
        screen.getByRole('button', { name: 'Click again to confirm' })
      );
      expect(replaceSpy).toHaveBeenCalledTimes(1);
      expect(replaceSpy).toHaveBeenCalledWith(defaultConfig);
    } finally {
      replaceSpy.mockRestore();
    }
  });
});

import './mocks/match-media';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from '../../../widgets/config-widget/src/components/toast';
import { Toaster } from '../../../widgets/config-widget/src/components/Toaster';
import { ConfigManagement } from '../../../widgets/config-widget/src/components/pages/ConfigManagement';
import { STORAGE_KEY, v1Fixture } from './helpers';

function renderPage() {
  render(
    <>
      <Toaster />
      <ConfigManagement />
    </>
  );
}

function importFile(contents: string) {
  const input = document.querySelector(
    'input[type="file"]'
  ) as HTMLInputElement;
  fireEvent.change(input, {
    target: {
      files: [
        new File([contents], 'config.json', { type: 'application/json' }),
      ],
    },
  });
}

afterEach(() => {
  cleanup();
  toast.dismiss();
  vi.restoreAllMocks();
});

describe('Config Management toasts', () => {
  it('shows a toast when a valid config file is imported', async () => {
    renderPage();

    importFile(
      JSON.stringify(
        v1Fixture((config) => {
          config.app.radius = '0.75rem';
        })
      )
    );

    expect(await screen.findByText('Configuration imported')).toBeTruthy();
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
    };
    expect(stored.app.radius).toBe('0.75rem');
  });

  it('shows an error toast with a close button when the file is not valid JSON', async () => {
    renderPage();

    importFile('{bad json');

    expect(
      await screen.findByText('Failed to import configuration')
    ).toBeTruthy();
    expect(await screen.findByText(/isn't valid JSON/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('lists validation problems in an error toast', async () => {
    const invalid = v1Fixture() as unknown as Record<string, unknown>;
    (invalid.app as Record<string, unknown>).radius = 42;
    renderPage();

    importFile(JSON.stringify(invalid));

    expect(await screen.findByText(/app\.radius/)).toBeTruthy();
    expect(screen.getByText('Failed to import configuration')).toBeTruthy();
  });

  it('shows a toast when the config export has been saved', async () => {
    const createObjectURL = vi.fn(() => 'blob:config');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Download Config' }));

    expect(await screen.findByText('Configuration saved')).toBeTruthy();
    expect(screen.getByText('Saved to your Downloads folder.')).toBeTruthy();
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:config');
  });
});

describe('Reset confirmation dialog', () => {
  function importThenOpenResetDialog() {
    importFile(
      JSON.stringify(
        v1Fixture((config) => {
          config.app.radius = '3rem';
        })
      )
    );
    return waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem(STORAGE_KEY) as string).app.radius
      ).toBe('3rem')
    );
  }

  it('keeps the current config when the reset is cancelled', async () => {
    renderPage();
    await importThenOpenResetDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Config' }));

    expect(
      screen.getByRole('dialog', { name: 'Reset all settings?' })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
    };
    expect(stored.app.radius).toBe('3rem');
  });

  it('resets every setting to defaults after confirming', async () => {
    renderPage();
    await importThenOpenResetDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Config' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset settings' }));

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
    };
    expect(stored.app.radius).toBe('0.5rem');
  });
});

import './mocks/match-media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { toast } from '../../../widgets/config-widget/src/components/toast';
import { Toaster } from '../../../widgets/config-widget/src/components/Toaster';
import { ThemePicker } from '../../../widgets/config-widget/src/components/theme/ThemePicker';
import { useRootConfigStore } from '../src/store';
import type { Theme } from '../src/types';
import { defaultConfigSnapshot } from './helpers';

function makeTheme(id: string, name: string): Theme {
  return {
    id,
    name,
    colors: {
      '--background': '#abcdef',
      '--primary': '#556677',
      '--button': '#223344',
    },
  };
}

function renderPicker() {
  render(
    <>
      <Toaster />
      <ThemePicker />
    </>
  );
}

afterEach(() => {
  cleanup();
  toast.dismiss();
});

describe('deleting a saved theme', () => {
  it('offers an undo that restores the theme with its id and position', async () => {
    const store = useRootConfigStore.getState();
    store.addTheme(makeTheme('user-a', 'User A'));
    store.addTheme(makeTheme('user-b', 'User B'));
    const afterAdd = useRootConfigStore.getState().app.themes.length;
    renderPicker();

    fireEvent.click(screen.getByRole('button', { name: 'Remove User A' }));

    expect(await screen.findByText('Deleted "User A"')).toBeTruthy();
    const afterDelete = useRootConfigStore.getState().app.themes;
    expect(afterDelete).toHaveLength(afterAdd - 1);
    expect(afterDelete[afterDelete.length - 1]?.id).toBe('user-b');

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    const restored = useRootConfigStore.getState().app.themes;
    expect(restored).toHaveLength(afterAdd);
    expect(restored[restored.length - 2]?.id).toBe('user-a');
    expect(restored[restored.length - 1]?.id).toBe('user-b');
  });

  it('undo also restores the theme as the active one when it was active', async () => {
    const before = useRootConfigStore.getState().app.themes.length;
    const store = useRootConfigStore.getState();
    store.addTheme(makeTheme('user-2', 'User Two'));
    store.setAppSetting('currentThemeId', 'user-2');
    renderPicker();

    fireEvent.click(screen.getByRole('button', { name: 'Remove User Two' }));
    expect(await screen.findByText('Deleted "User Two"')).toBeTruthy();
    expect(useRootConfigStore.getState().app.currentThemeId).toBe(
      defaultConfigSnapshot.app.currentThemeId
    );

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    expect(useRootConfigStore.getState().app.currentThemeId).toBe('user-2');
    expect(useRootConfigStore.getState().app.themes).toHaveLength(before + 1);
  });
});

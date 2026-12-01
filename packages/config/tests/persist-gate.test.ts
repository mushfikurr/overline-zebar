import { beforeEach, describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  STORAGE_KEY,
  defaultConfigSnapshot,
  freshStoreModule,
  v1Fixture,
} from './helpers';
import { cloneConfig } from '../src/store';

beforeEach(() => {
  localStorage.clear();
});

describe('persist gate protections', () => {
  it('archives the user config before overwriting it with defaults', async () => {
    const userRaw = JSON.stringify(
      v1Fixture((config) => {
        config.app.radius = '7rem';
      })
    );
    localStorage.setItem(STORAGE_KEY, userRaw);
    const store = (await freshStoreModule()).createRootConfigStore();

    store.getState().replaceConfig(cloneConfig(defaultConfigSnapshot));

    expect(localStorage.getItem(BACKUP_KEY)).toBe(userRaw);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify(defaultConfigSnapshot)
    );
  });

  it('never archives when the stored config already equals defaults', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultConfigSnapshot));
    const store = (await freshStoreModule()).createRootConfigStore();

    store.getState().replaceConfig(cloneConfig(defaultConfigSnapshot));

    expect(localStorage.getItem(BACKUP_KEY)).toBeNull();
  });

  it('preserves edits another window wrote to storage between local renders', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1Fixture()));
    const { createRootConfigStore } = await freshStoreModule();
    const windowB = createRootConfigStore();
    const windowA = createRootConfigStore();

    windowA.getState().setAppSetting('radius', '5rem');
    windowB.getState().setWidgetSetting('main', 'marginX', 42);

    const after = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
      widgets: Record<string, Record<string, unknown>>;
    };
    expect(after.app.radius).toBe('5rem');
    expect(after.widgets.main.marginX).toBe(42);
  });

  it('preserves cross-window edits to different properties of the same widget', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1Fixture()));
    const { createRootConfigStore } = await freshStoreModule();
    const windowB = createRootConfigStore();
    const windowA = createRootConfigStore();

    windowA.getState().setWidgetSetting('main', 'marginX', 42);
    windowB.getState().setWidgetSetting('main', 'marginY', 7);

    const after = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      widgets: Record<string, Record<string, unknown>>;
    };
    expect(after.widgets.main.marginX).toBe(42);
    expect(after.widgets.main.marginY).toBe(7);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BACKUP_KEY,
  CORRUPT_KEY,
  STORAGE_KEY,
  defaultConfigSnapshot,
  flush,
  freshStore,
  freshStoreModule,
  stateData,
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

  it('replaces an older backup with the config being overwritten', async () => {
    const userRaw = JSON.stringify(
      v1Fixture((config) => {
        config.app.radius = '7rem';
      })
    );
    localStorage.setItem(STORAGE_KEY, userRaw);
    localStorage.setItem(
      BACKUP_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          config.app.radius = '1rem';
        })
      )
    );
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

  it('replaces a stored document whose app or widgets is not an object instead of throwing', async () => {
    const malformed = JSON.stringify({
      version: 1,
      app: null,
      widgets: {},
    });
    localStorage.setItem(STORAGE_KEY, malformed);
    const store = (await freshStoreModule()).createRootConfigStore();

    expect(() =>
      store.getState().setAppSetting('radius', '5rem')
    ).not.toThrow();

    const after = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
    };
    expect(after.app.radius).toBe('5rem');
    expect(localStorage.getItem(CORRUPT_KEY)).toBe(malformed);
  });

  it('lets an import replace a stored document whose app is not an object', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, app: null, widgets: {} })
    );
    const store = (await freshStoreModule()).createRootConfigStore();

    expect(() =>
      store.getState().replaceConfig(cloneConfig(defaultConfigSnapshot))
    ).not.toThrow();

    expect(localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify(defaultConfigSnapshot)
    );
  });
});

describe('storage write failures', () => {
  it('a failed write does not throw out of an action, keeps the in-memory update and skips the change event', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1Fixture()));
    const store = await freshStore();
    await flush(30);
    const { tauriEmit } = await import('./mocks/zebar');
    const { logger } = await import('../src/utils/logger');
    tauriEmit.mockClear();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const original = Storage.prototype.setItem;
    const boom = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key, value) => {
        if (key === STORAGE_KEY) throw new Error('QuotaExceededError');
        original.call(localStorage, key, value);
      });
    try {
      expect(() =>
        store.getState().setAppSetting('radius', '9rem')
      ).not.toThrow();
      expect(store.getState().app.radius).toBe('9rem');
      const stored = JSON.parse(
        localStorage.getItem(STORAGE_KEY) as string
      ) as {
        app: { radius: string };
      };
      expect(stored.app.radius).toBe(defaultConfigSnapshot.app.radius);
      await flush(3);
      expect(tauriEmit).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      boom.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('a failed startup write does not break store creation', async () => {
    localStorage.clear();
    const original = Storage.prototype.setItem;
    const boom = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key, value) => {
        if (key === STORAGE_KEY) throw new Error('QuotaExceededError');
        original.call(localStorage, key, value);
      });
    try {
      const store = await freshStore();
      expect(stateData(store)).toEqual(defaultConfigSnapshot);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    } finally {
      boom.mockRestore();
    }
  });
});

describe('settings set to undefined', () => {
  it('removes the setting from storage instead of throwing', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          config.widgets['config-widget'].isVisible = true;
        })
      )
    );
    const store = (await freshStoreModule()).createRootConfigStore();

    expect(() =>
      store.getState().setWidgetSetting('config-widget', 'isVisible', undefined)
    ).not.toThrow();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      widgets: Record<string, Record<string, unknown>>;
    };
    expect(stored.widgets['config-widget']).not.toHaveProperty('isVisible');
    expect(store.getState().widgets['config-widget'].isVisible).toBeUndefined();
  });
});

describe('recovery after a failed save', () => {
  async function storeWithFailedSave() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1Fixture()));
    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();
    const notices = await import('../src/notices');
    const original = Storage.prototype.setItem;
    const boom = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key, value) => {
        if (key === STORAGE_KEY) throw new Error('QuotaExceededError');
        original.call(localStorage, key, value);
      });
    try {
      store.getState().setAppSetting('radius', '9rem');
    } finally {
      boom.mockRestore();
    }
    return { store, notices };
  }

  it('writes the change whose save failed together with the next successful one', async () => {
    const { store, notices } = await storeWithFailedSave();
    expect(notices.useConfigNotices.getState().notices).toHaveLength(1);

    store.getState().setWidgetSetting('main', 'marginX', 42);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
      widgets: { main: { marginX: number } };
    };
    expect(stored.app.radius).toBe('9rem');
    expect(stored.widgets.main.marginX).toBe(42);
    expect(notices.useConfigNotices.getState().notices).toHaveLength(0);
  });

  it('clears the notice once the unsaved change is reverted', async () => {
    const { store, notices } = await storeWithFailedSave();

    store.getState().setAppSetting('radius', defaultConfigSnapshot.app.radius);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
    };
    expect(stored.app.radius).toBe(defaultConfigSnapshot.app.radius);
    expect(notices.useConfigNotices.getState().notices).toHaveLength(0);
  });
});

import './mocks/match-media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import {
  STORAGE_KEY,
  defaultConfigSnapshot,
  freshStoreModule,
  stateData,
  v1Fixture,
} from './helpers';

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  localStorage.clear();
});

describe('notices raised from the config store', () => {
  it('raises a reset-paths notice when invalid settings are dropped at load', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          const app = config.app as unknown as Record<string, unknown>;
          app.radius = 42;
        })
      )
    );
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    storeModule.createRootConfigStore();

    const { notices } = noticesModule.useConfigNotices.getState();
    expect(notices).toHaveLength(1);
    expect(notices[0].kind).toBe('reset-paths');
    expect(notices[0].message).toContain('app.radius');
    expect(notices[0].message).toContain('1 invalid setting to defaults');
  });

  it('lists the first three dropped paths and summarizes the rest', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          const app = config.app as unknown as Record<string, unknown>;
          const main = config.widgets.main as unknown as Record<
            string,
            unknown
          >;
          app.radius = 42;
          app.fontFamily = 42;
          main.marginX = 'nope';
          main.paddingLeft = 'nope';
        })
      )
    );
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();

    const { notices } = noticesModule.useConfigNotices.getState();
    expect(notices).toHaveLength(1);
    expect(notices[0].message).toContain('4 invalid settings');
    expect(notices[0].message).toContain('app.radius');
    expect(notices[0].message).toContain('app.fontFamily');
    expect(notices[0].message).toContain('widgets.main.marginX');
    expect(notices[0].message).toContain(' and 1 more');
    expect(stateData(store).app.radius).toBe(defaultConfigSnapshot.app.radius);
  });

  it('raises a defaults-in-memory notice when the stored config is unreadable', async () => {
    localStorage.setItem(STORAGE_KEY, '{bad json');
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    storeModule.createRootConfigStore();

    const { notices } = noticesModule.useConfigNotices.getState();
    expect(notices).toHaveLength(1);
    expect(notices[0].kind).toBe('defaults-in-memory');
  });

  it('clears the defaults-in-memory notice once an edit has replaced the unreadable config', async () => {
    localStorage.setItem(STORAGE_KEY, '{bad json');
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();
    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(1);

    store.getState().setAppSetting('radius', '3rem');

    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(0);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
    };
    expect(stored.app.radius).toBe('3rem');
  });

  it('raises one save-failed notice for repeated failed saves', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1Fixture()));
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();
    const original = Storage.prototype.setItem;
    const boom = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key, value) => {
        if (key === STORAGE_KEY) throw new Error('QuotaExceededError');
        original.call(localStorage, key, value);
      });
    try {
      store.getState().setAppSetting('radius', '9rem');
      expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(1);
      expect(noticesModule.useConfigNotices.getState().notices[0].kind).toBe(
        'save-failed'
      );

      store.getState().setAppSetting('radius', '10rem');
      expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(1);
    } finally {
      boom.mockRestore();
    }
  });

  it('clears the save-failed notice after the next successful save', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1Fixture()));
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();
    const original = Storage.prototype.setItem;
    const boom = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key, value) => {
        if (key === STORAGE_KEY) throw new Error('QuotaExceededError');
        original.call(localStorage, key, value);
      });
    try {
      store.getState().setAppSetting('radius', '9rem');
      expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(1);
    } finally {
      boom.mockRestore();
    }

    store.getState().setAppSetting('radius', '10rem');

    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(0);
  });

  it('clears the reset notice and repairs storage when a valid config is imported', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          const app = config.app as unknown as Record<string, unknown>;
          app.radius = 42;
        })
      )
    );
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();
    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(1);

    store.getState().replaceConfig(storeModule.cloneConfig(stateData(store)));

    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(0);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: unknown };
    };
    expect(stored.app.radius).toBe(defaultConfigSnapshot.app.radius);
  });

  it('repairs the stored value on the next edit and clears the reset notice', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          const app = config.app as unknown as Record<string, unknown>;
          app.radius = 42;
        })
      )
    );
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();

    store.getState().setWidgetSetting('main', 'marginX', 5);

    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(0);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: unknown };
      widgets: { main: { marginX: number } };
    };
    expect(stored.app.radius).toBe(defaultConfigSnapshot.app.radius);
    expect(stored.widgets.main.marginX).toBe(5);
  });

  it('repairs a dropped array element in storage on the next edit', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        v1Fixture((config) => {
          const threshold = config.widgets.main.systemStatThresholds[1];
          (threshold as unknown as Record<string, unknown>).labelColor =
            'bogus';
        })
      )
    );
    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();

    store.getState().setAppSetting('radius', '2rem');

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { radius: string };
      widgets: { main: { systemStatThresholds: { id: string }[] } };
    };
    expect(stored.app.radius).toBe('2rem');
    expect(stored.widgets.main.systemStatThresholds.map((t) => t.id)).toEqual([
      'stat-1',
      'stat-3',
    ]);
  });

  it('clears the unreadable-config notice when a config is imported', async () => {
    localStorage.setItem(STORAGE_KEY, '{bad json');
    const storeModule = await freshStoreModule();
    const noticesModule = await import('../src/notices');
    const store = storeModule.createRootConfigStore();
    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(1);

    store
      .getState()
      .replaceConfig(storeModule.cloneConfig(defaultConfigSnapshot));

    expect(noticesModule.useConfigNotices.getState().notices).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string)).toEqual(
      defaultConfigSnapshot
    );
  });
});

describe('notices store behavior', () => {
  it('dedupes notices by id and keeps dismissed ids suppressed', async () => {
    vi.resetModules();
    const { pushNotice, useConfigNotices } = await import('../src/notices');

    pushNotice('save-failed', 'storage', 'a');
    pushNotice('save-failed', 'storage', 'a');
    expect(useConfigNotices.getState().notices).toHaveLength(1);

    useConfigNotices.getState().dismiss('save-failed:storage');
    expect(useConfigNotices.getState().notices).toHaveLength(0);

    pushNotice('save-failed', 'storage', 'a');
    expect(useConfigNotices.getState().notices).toHaveLength(0);
  });

  it('clear empties notices and resets dismissal memory', async () => {
    vi.resetModules();
    const { pushNotice, useConfigNotices } = await import('../src/notices');

    pushNotice('defaults-in-memory', 'storage', 'a');
    expect(useConfigNotices.getState().notices).toHaveLength(1);

    useConfigNotices.getState().clear();
    expect(useConfigNotices.getState().notices).toHaveLength(0);

    pushNotice('defaults-in-memory', 'storage', 'a');
    expect(useConfigNotices.getState().notices).toHaveLength(1);
  });
});

describe('ConfigNotices component', () => {
  it('renders notices as dismissible alerts', async () => {
    vi.resetModules();
    const noticesModule = await import('../src/notices');
    const { ConfigNotices } = await import(
      '../../../widgets/config-widget/src/components/ConfigNotices'
    );
    noticesModule.pushNotice(
      'save-failed',
      'storage',
      'Test notice: storage is unavailable.'
    );

    render(createElement(ConfigNotices));
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Test notice: storage is unavailable.');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notice' }));
    expect(screen.queryByRole('alert')).toBeNull();
  }, 20000);
});

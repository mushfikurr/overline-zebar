import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  CORRUPT_KEY,
  STORAGE_KEY,
  defaultConfigSnapshot,
  flush,
  freshStore,
  freshStoreModule,
  persistedConfigParsed,
  persistedConfigRaw,
  stateData,
  v1Fixture,
} from './helpers';
import type { RootConfig, Theme, Threshold } from '../src/types';
import { RootConfigSchema } from '../src/zod-types';

const presetPresetIds = defaultConfigSnapshot.app.themes.map((t) => t.id);

function makeTheme(id: string, name: string): Theme {
  return {
    id,
    name,
    colors: {
      '--border': '#123456',
      '--background': '#abcdef',
      '--background-deeper': '#0f0f0f',
      '--button': '#223344',
      '--button-border': '#334455',
      '--primary': '#556677',
      '--primary-border': '#667788',
      '--primary-text': '#ffffff',
      '--text': '#ffffff',
      '--text-muted': '#dddddd',
      '--icon': '#999999',
      '--success': '#00ff00',
      '--danger': '#ff0000',
      '--warning': '#ffff00',
    },
  };
}

describe('fresh install parity', () => {
  it('starts with defaults and stores legacy raw format', async () => {
    const store = await freshStore();

    expect(stateData(store)).toEqual(defaultConfigSnapshot);
    expect(store.getState().app.themes.map((t) => t.id)).toEqual(
      presetPresetIds
    );

    expect(persistedConfigParsed()).toEqual(defaultConfigSnapshot);

    const parsed = persistedConfigParsed() as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(['app', 'version', 'widgets']);
    expect(parsed).not.toHaveProperty('state');
    expect(parsed).not.toHaveProperty('persist');
  });
});

describe('v1 migration parity', () => {
  it('loads a release-era config with zero loss via fresh module hydration', async () => {
    const fixture = v1Fixture((config) => {
      config.app.radius = '0.75rem';
      config.app.fontFamily = 'JetBrains Mono';
      config.app.currentThemeId = 'custom-x';
      config.app.useAutoTiling = true;
      config.widgets.main.systemStatThresholds[1].max = 90;
      config.app.themes.push(makeTheme('custom-x', 'Custom X'));
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));

    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();
    const state = stateData(store);

    expect(state).toEqual(fixture);
    expect(store.getState().app.themes.map((t) => t.id)).toEqual([
      ...presetPresetIds,
      'custom-x',
    ]);
    expect(store.getState().app.currentThemeId).toBe('custom-x');
    expect(store.getState().widgets.main.systemStatThresholds[1].max).toBe(90);
  });
});

describe('corrupted config parity', () => {
  it('recovers schema-invalid JSON by resetting only the invalid paths without overwriting storage', async () => {
    const fixture = v1Fixture((config) => {
      config.app.fontFamily = 'JetBrains Mono';
      config.widgets.main.marginX = 42;
    });
    const raw = JSON.stringify({
      ...fixture,
      app: { ...fixture.app, radius: 42 },
      extra: 'x'.repeat(20000),
    });
    localStorage.setItem(STORAGE_KEY, raw);

    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();
    const state = stateData(store);

    expect(state.app.radius).toBe(defaultConfigSnapshot.app.radius);
    expect(state.app.fontFamily).toBe('JetBrains Mono');
    expect(state.widgets.main.marginX).toBe(42);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(localStorage.getItem(CORRUPT_KEY)).toBe(raw);
  });

  it('archives literal undefined storage but never overwrites it when no backup exists', async () => {
    localStorage.setItem(STORAGE_KEY, 'undefined');

    const store = await freshStore();

    expect(localStorage.getItem(CORRUPT_KEY)).toBe('undefined');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('undefined');
    expect(stateData(store)).toEqual(defaultConfigSnapshot);
  });

  it('self-heals from backup when the main key is the literal undefined string', async () => {
    const fixture = v1Fixture((config) => {
      config.app.radius = '1rem';
      config.app.themes.push(makeTheme('backup-y', 'Backup Y'));
    });
    const backupRaw = JSON.stringify(fixture);
    localStorage.setItem(STORAGE_KEY, 'undefined');
    localStorage.setItem(BACKUP_KEY, backupRaw);

    const store = await freshStore();

    expect(localStorage.getItem(CORRUPT_KEY)).toBe('undefined');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(backupRaw);
    expect(stateData(store)).toEqual(fixture);
    expect(store.getState().app.themes.map((t) => t.id)).toEqual([
      ...presetPresetIds,
      'backup-y',
    ]);
  });

  it('archives garbage json storage and runs defaults in memory without overwriting storage', async () => {
    localStorage.setItem(STORAGE_KEY, '{bad json');

    const store = await freshStore();

    expect(localStorage.getItem(CORRUPT_KEY)).toBe('{bad json');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{bad json');
    expect(localStorage.getItem(BACKUP_KEY)).toBeNull();
    expect(stateData(store)).toEqual(defaultConfigSnapshot);

    await flush(3);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{bad json');
  });

  it('replaces an older corrupted copy when healing from backup', async () => {
    const backupRaw = JSON.stringify(
      v1Fixture((config) => {
        config.app.radius = '1rem';
      })
    );
    localStorage.setItem(CORRUPT_KEY, '{older corrupt');
    localStorage.setItem(BACKUP_KEY, backupRaw);
    localStorage.setItem(STORAGE_KEY, '{bad json #2');

    const store = await freshStore();

    expect(localStorage.getItem(CORRUPT_KEY)).toBe('{bad json #2');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(backupRaw);
    expect(stateData(store).app.radius).toBe('1rem');
  });

  it('replaces an older corrupted copy when invalid paths are reset', async () => {
    const raw = JSON.stringify(
      v1Fixture((config) => {
        config.app.radius = 42 as unknown as string;
      })
    );
    localStorage.setItem(CORRUPT_KEY, '{older corrupt');
    localStorage.setItem(STORAGE_KEY, raw);

    await freshStore();

    expect(localStorage.getItem(CORRUPT_KEY)).toBe(raw);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it('drops only the bad theme element and keeps every other setting', async () => {
    const fixture = v1Fixture((config) => {
      config.app.radius = '7rem';
      (config.app.themes as unknown[]).push(null);
    });
    const raw = JSON.stringify(fixture);
    localStorage.setItem(STORAGE_KEY, raw);

    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();
    const noticesModule = await import('../src/notices');

    expect(store.getState().app.radius).toBe('7rem');
    expect(store.getState().app.themes.map((t) => t.id)).toEqual(
      defaultConfigSnapshot.app.themes.map((t) => t.id)
    );
    const { notices } = noticesModule.useConfigNotices.getState();
    expect(notices).toHaveLength(1);
    expect(notices[0].kind).toBe('reset-paths');
    expect(notices[0].message).toContain('app.themes');
    expect(localStorage.getItem(CORRUPT_KEY)).toBe(raw);

    store.getState().setAppSetting('radius', '2rem');
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string) as {
      app: { themes: unknown[] };
    };
    expect(stored.app.themes).not.toContain(null);
  });

  it('loads the rest of the config when themes is not an array', async () => {
    const fixture = v1Fixture((config) => {
      config.app.radius = '7rem';
    });
    (fixture.app as Record<string, unknown>).themes = 'oops';
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));

    const store = await freshStore();

    expect(store.getState().app.radius).toBe('7rem');
  });

  it('never overwrites garbage storage during hydration even when a backup self-heal ran once', async () => {
    const backupRaw = JSON.stringify(v1Fixture());
    localStorage.setItem(STORAGE_KEY, '{bad json');
    localStorage.setItem(BACKUP_KEY, backupRaw);

    await freshStore();

    expect(localStorage.getItem(STORAGE_KEY)).toBe(backupRaw);
    expect(localStorage.getItem(CORRUPT_KEY)).toBe('{bad json');
    expect(localStorage.getItem(BACKUP_KEY)).toBe(backupRaw);
  });
});

describe('theme action parity', () => {
  it('editing a theme does not disturb references of other themes', async () => {
    const store = await freshStore();
    const before = store.getState().app.themes;

    const updated = {
      ...before[0],
      name: 'Default Edited',
      colors: { ...before[0].colors, '--border': '#999999' },
    };
    store.getState().updateTheme(updated);

    const after = store.getState().app.themes;
    expect(after[0]).toEqual(updated);
    expect(after[0]).toBe(updated);
    expect(after).toHaveLength(before.length);
    for (let i = 1; i < before.length; i += 1) {
      expect(after[i]).toBe(before[i]);
    }
  });

  it('unrelated widget edits keep theme object references intact', async () => {
    const store = await freshStore();
    const before = store.getState().app.themes;

    store.getState().setWidgetSetting('main', 'marginX', 42);

    const after = store.getState().app.themes;
    expect(after).toHaveLength(before.length);
    for (let i = 0; i < before.length; i += 1) {
      expect(after[i]).toBe(before[i]);
    }
  });

  it('add and delete a user theme while all preset themes survive', async () => {
    const store = await freshStore();
    const before = store.getState().app.themes;

    store.getState().addTheme(makeTheme('user-1', 'User One'));
    expect(store.getState().app.themes.map((t) => t.id)).toEqual([
      ...presetPresetIds,
      'user-1',
    ]);

    store.getState().deleteTheme('user-1');
    expect(store.getState().app.themes.map((t) => t.id)).toEqual(
      presetPresetIds
    );
    expect(store.getState().app.themes).toHaveLength(before.length);
  });

  it('backfills ids for legacy id-less themes and persists the result', async () => {
    const fixture = v1Fixture((config) => {
      const legacy = makeTheme('', 'Legacy Theme');
      const legacyWithoutId = { ...legacy } as Record<string, unknown>;
      delete legacyWithoutId.id;
      config.app.themes.push(legacyWithoutId as unknown as Theme);
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));

    const store = await freshStore();
    const themes = store.getState().app.themes;

    expect(themes).toHaveLength(presetPresetIds.length + 1);
    for (const theme of themes) {
      expect(typeof theme.id).toBe('string');
      expect(theme.id.length).toBeGreaterThan(0);
    }
    const legacy = themes.find((t) => t.name === 'Legacy Theme');
    expect(legacy).toBeDefined();
    expect(legacy?.id).not.toBe('');

    expect(persistedConfigRaw()).not.toBeNull();
    const stored = persistedConfigParsed() as { app: { themes: Theme[] } };
    const storedLegacy = stored.app.themes.find(
      (t) => t.name === 'Legacy Theme'
    );
    expect(storedLegacy?.id).toBe(legacy?.id);
    for (const presetId of presetPresetIds) {
      expect(stored.app.themes.map((t) => t.id)).toContain(presetId);
    }
  });

  it('drops only the corrupt theme and keeps every other setting', async () => {
    const fixture = v1Fixture((config) => {
      config.app.radius = '0.75rem';
      const corrupt = makeTheme('corrupt-1', 'Corrupt One');
      const corruptWithoutName = corrupt as Record<string, unknown>;
      delete corruptWithoutName.name;
      config.app.themes.push(corruptWithoutName as unknown as Theme);
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));

    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();
    const themes = store.getState().app.themes;

    expect(store.getState().app.radius).toBe('0.75rem');
    expect(themes.map((t) => t.id)).not.toContain('corrupt-1');
    for (const presetId of presetPresetIds) {
      expect(themes.map((t) => t.id)).toContain(presetId);
    }
  });
});

describe('storage format compatibility', () => {
  it('persists state as plain {version, app, widgets} with no envelope or serialized functions', async () => {
    const store = await freshStore();
    store.getState().setWidgetSetting('main', 'marginX', 7);
    store.getState().setAppSetting('radius', '2rem');
    store.getState().addTheme(makeTheme('user-2', 'User Two'));

    const raw = persistedConfigRaw();
    expect(raw).not.toBeNull();
    expect(raw).not.toBe('undefined');
    expect(raw).not.toContain('function');
    expect(() => JSON.parse(raw as string)).not.toThrow();

    const parsed = persistedConfigParsed() as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(['app', 'version', 'widgets']);
    expect(parsed).toEqual(stateData(store));
  });

  it('hydrates a handcrafted legacy v1-shaped string', async () => {
    const legacyV1 = {
      version: 1,
      app: {
        radius: '0.25rem',
        currentThemeId: 'latte',
        themes: defaultConfigSnapshot.app.themes,
      },
      widgets: {
        main: {
          marginX: 3,
          timeFormat: 'HH:mm',
        },
      },
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyV1));

    const store = await freshStore();
    const state = store.getState();

    expect(state.app.radius).toBe('0.25rem');
    expect(state.app.currentThemeId).toBe('latte');
    expect(state.app.windowEffect).toBe(defaultConfigSnapshot.app.windowEffect);
    expect(state.app.themes.map((t) => t.id)).toEqual(presetPresetIds);
    expect(state.widgets.main.marginX).toBe(3);
    expect(state.widgets.main.timeFormat).toBe('HH:mm');
    expect(state.widgets.main.weatherUnit).toBe(
      defaultConfigSnapshot.widgets.main.weatherUnit
    );
  });

  it('isVisible and alwaysOn survive a hydration round-trip for main and config-widget', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        app: { radius: '0.5rem', themes: defaultConfigSnapshot.app.themes },
        widgets: {
          main: { isVisible: false, alwaysOn: true },
          'config-widget': { isVisible: false, alwaysOn: true },
        },
      })
    );

    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();
    const state = store.getState();

    expect(state.widgets.main.isVisible).toBe(false);
    expect(state.widgets.main.alwaysOn).toBe(true);
    expect(state.widgets['config-widget'].isVisible).toBe(false);
    expect(state.widgets['config-widget'].alwaysOn).toBe(true);
  });
});

describe('persist guard', () => {
  it('keeps storage valid json for every action type and never the string undefined', async () => {
    const store = await freshStore();

    const actions = [
      () => store.getState().setAppSetting('radius', '3rem'),
      () => store.getState().setWidgetSetting('main', 'marginX', 11),
      () =>
        store
          .getState()
          .updateWidgetSettings('main', { showSystray: false, marginX: 12 }),
      () => store.getState().addTheme(makeTheme('guard-1', 'Guard One')),
      () => store.getState().updateTheme(makeTheme('guard-1', 'Guard Renamed')),
      () => store.getState().deleteTheme('guard-1'),
      () => store.getState().setWidgetVisibility('main', false),
      () =>
        store
          .getState()
          .replaceConfig(
            JSON.parse(
              JSON.stringify(stateData(store))
            ) as unknown as RootConfig
          ),
    ];

    for (const action of actions) {
      action();
      const raw = localStorage.getItem(STORAGE_KEY);
      expect(raw).not.toBe('undefined');
      expect(raw).not.toBeUndefined();
      const parsed = JSON.parse(raw as string);
      expect(Object.keys(parsed)).toEqual(
        expect.arrayContaining(['app', 'widgets'])
      );
    }
  });
});

describe('replaceConfig argument safety', () => {
  it('applies the incoming config without freezing the caller objects', async () => {
    const incoming = v1Fixture((config) => {
      config.app.radius = '4rem';
    });
    expect(Object.isFrozen(incoming.app)).toBe(false);
    expect(Object.isFrozen(incoming.widgets)).toBe(false);

    const store = await freshStore();
    store.getState().replaceConfig(incoming);

    expect(stateData(store).app.radius).toBe('4rem');
    expect(stateData(store)).toEqual(incoming);
    expect(Object.isFrozen(incoming.app)).toBe(false);
    expect(Object.isFrozen(incoming.widgets)).toBe(false);
  });
});

describe('schema-derived defaults', () => {
  it('widget defaults come from the schema, not a hand-written copy', () => {
    expect(RootConfigSchema.shape.widgets.parse({})).toEqual(
      defaultConfigSnapshot.widgets
    );
  });

  it('import and hydration agree on defaults for a document missing threshold keys', () => {
    const parsed = RootConfigSchema.parse({
      version: 1,
      app: { themes: [] },
      widgets: {},
    });
    for (const key of [
      'weatherThresholds',
      'systemStatThresholds',
      'batteryThresholds',
    ] as const) {
      expect(parsed.widgets.main[key].map((t) => t.id)).toEqual(
        defaultConfigSnapshot.widgets.main[key].map((t) => t.id)
      );
    }
  });

  it('drops every corrupt array element and keeps the valid ones', async () => {
    const badStats = [
      { id: 'stat-1', min: 0, max: 70, labelColor: '--text' },
      { id: 'bad-1', min: 70, max: 85 },
      { id: 'stat-3', min: 85, max: 100, labelColor: '--danger' },
      { id: 'bad-2', min: 0, max: 100, labelColor: 'bogus' },
    ] as unknown as Threshold[];
    const fixture = v1Fixture((config) => {
      config.app.radius = '0.75rem';
      config.widgets.main.systemStatThresholds = badStats;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));

    const storeModule = await freshStoreModule();
    const store = storeModule.createRootConfigStore();

    expect(stateData(store).app.radius).toBe('0.75rem');
    expect(
      store.getState().widgets.main.systemStatThresholds.map((t) => t.id)
    ).toEqual(['stat-1', 'stat-3']);
  });

  it('a stored empty thresholds array is respected instead of being refilled from defaults', async () => {
    const fixture = v1Fixture((config) => {
      config.widgets.main.weatherThresholds = [];
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));

    const store = await freshStore();

    expect(store.getState().widgets.main.weatherThresholds).toEqual([]);
  });
});

import { create, StateCreator } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { ZodIssue } from 'zod';
import {
  AllWidgetSettings,
  RootConfig,
  Theme,
  WidgetSettingsMap,
} from './types';
import { defaultConfig } from './defaults/default-config';
import { deepMerge } from './utils/deepMerge';
import { generateId } from './utils/generateId';
import { logger } from './utils/logger';
import { RootConfigSchema } from './zod-types';

export const STORAGE_KEY = 'overline-zebar-config';
const BACKUP_KEY = 'overline-zebar-config-backup';
const CORRUPT_KEY = 'overline-zebar-config-corrupted';
const selfId = crypto.randomUUID();

export type ConfigActions = {
  replaceConfig: (config: RootConfig) => void;
  setAppSetting: <K extends Exclude<keyof RootConfig['app'], 'themes'>>(
    key: K,
    value: RootConfig['app'][K]
  ) => void;
  setWidgetSetting: <
    W extends keyof WidgetSettingsMap,
    K extends keyof WidgetSettingsMap[W],
  >(
    widget: W,
    key: K,
    value: WidgetSettingsMap[W][K]
  ) => void;
  updateWidgetSettings: <W extends keyof WidgetSettingsMap>(
    widget: W,
    settings: Partial<WidgetSettingsMap[W]>
  ) => void;
  addTheme: (theme: Theme) => void;
  updateTheme: (theme: Theme) => void;
  deleteTheme: (themeId: string) => void;
  setWidgetVisibility: (
    widget: keyof AllWidgetSettings,
    visible: boolean
  ) => void;
};

export type ConfigStore = RootConfig & ConfigActions;

type ConfigCreator = StateCreator<ConfigStore, [['zustand/immer', never]]>;

function parseJsonSafe(raw: unknown): unknown {
  if (typeof raw !== 'string' || raw.length === 0) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isDataConfig(value: unknown): value is RootConfig {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    'app' in value &&
    'widgets' in value
  );
}

export function stateData(state: ConfigStore): RootConfig {
  const { version, app, widgets } = state;
  return { version, app, widgets };
}

/*
 * Write-gate for every save to localStorage. Refuses non-JSON payloads
 * (a JSON.stringify(undefined) coerced to the literal string "undefined"
 * once wiped a user's full config) and archives a valid user config
 * before it can be replaced by defaults.
 *
 * persistConfig is the whole-snapshot path (fresh installs, unrecoverable
 * storage). persistPatch is the normal path: it applies only the leaves
 * that actually changed since the last local render into the stored
 * document, so two windows editing different settings never erase each
 * other via stale whole-snapshot writes.
 */
function persistConfig(config: RootConfig) {
  const raw = JSON.stringify(config);
  if (typeof raw !== 'string' || raw === 'undefined' || raw.length < 2) {
    logger.error(
      'Refused to persist invalid config payload',
      typeof config,
      new Error('invalid persist payload').stack
    );
    return;
  }

  const previous = localStorage.getItem(STORAGE_KEY);
  const previousParsed = parseJsonSafe(previous);
  if (previousParsed === undefined && typeof previous === 'string') {
    if (!localStorage.getItem(CORRUPT_KEY)) {
      localStorage.setItem(CORRUPT_KEY, previous);
    }
    logger.error('Overwriting corrupted stored config:', previous);
  }

  if (
    previousParsed !== undefined &&
    !fastDeepEqual(previousParsed, defaultConfig) &&
    fastDeepEqual(config, defaultConfig)
  ) {
    if (!localStorage.getItem(BACKUP_KEY)) {
      logger.warn(
        'Overwriting valid user config with defaults; archiving previous config'
      );
      localStorage.setItem(BACKUP_KEY, previous as string);
    }
  }

  localStorage.setItem(STORAGE_KEY, raw);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeSlice(
  target: Record<string, unknown>,
  previous: unknown,
  next: unknown
): boolean {
  const from = previous as Record<string, unknown> | undefined;
  const to = next as Record<string, unknown>;
  let changed = false;
  for (const key of Object.keys(to)) {
    if (from && from[key] === to[key]) continue;
    const storedChild = target[key];
    if (
      isPlainObject(storedChild) &&
      isPlainObject(from?.[key]) &&
      isPlainObject(to[key])
    ) {
      changed = mergeSlice(storedChild, from?.[key], to[key]) || changed;
    } else {
      target[key] = cloneConfig(to[key]);
      changed = true;
    }
  }
  if (from) {
    for (const key of Object.keys(from)) {
      if (!(key in to)) {
        delete target[key];
        changed = true;
      }
    }
  }
  return changed;
}

function persistPatch(previous: ConfigStore, next: ConfigStore) {
  const raw = localStorage.getItem(STORAGE_KEY);
  const stored = parseJsonSafe(raw);
  if (!isDataConfig(stored)) {
    persistConfig(stateData(next));
    return;
  }

  const storedIsDefault = fastDeepEqual(stored, defaultConfig);
  let changed = false;
  if (stored.version !== next.version) {
    stored.version = next.version;
    changed = true;
  }
  changed = mergeSlice(stored.app, previous.app, next.app) || changed;
  changed =
    mergeSlice(stored.widgets, previous.widgets, next.widgets) || changed;
  if (!changed) return;

  if (!storedIsDefault && fastDeepEqual(stored, defaultConfig)) {
    if (!localStorage.getItem(BACKUP_KEY)) {
      logger.warn('Overwriting valid user config with defaults; archiving');
      localStorage.setItem(BACKUP_KEY, raw as string);
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
}

export function cloneConfig<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function stripInvalidPaths<T>(
  value: T,
  issues: ZodIssue[]
): { config: T; paths: string[] } | null {
  const unique = [
    ...new Map(issues.map((i) => [i.path.join('.'), i.path])).values(),
  ];
  const paths = unique
    .map((path) =>
      path[0] === 'app' && path[1] === 'themes' ? path.slice(0, 3) : path
    )
    .sort((a, b) => b.length - a.length);
  const out = cloneConfig(value) as Record<string, unknown>;
  for (const path of paths) {
    let node: unknown = out;
    for (const seg of path.slice(0, -1)) {
      if (node === null || typeof node !== 'object') {
        node = undefined;
        break;
      }
      node = (node as Record<string, unknown>)[seg as string];
    }
    if (node === null || typeof node !== 'object') continue;
    const last = path[path.length - 1] as string;
    if (Array.isArray(node)) {
      const index = Number(last);
      if (Number.isInteger(index) && index >= 0 && index < node.length) {
        node.splice(index, 1);
      }
    } else {
      delete (node as Record<string, unknown>)[last];
    }
  }
  return { config: out as T, paths: paths.map((p) => p.join('.')) };
}

export function isOwnEvent(payload: unknown): boolean {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'from' in payload &&
    payload.from === selfId
  );
}

export function emitConfigChanged() {
  void import('zebar')
    .then(({ currentWidget }) =>
      currentWidget().tauriWindow.emit('config-changed', {
        source: 'v2',
        from: selfId,
      })
    )
    .catch(() => {});
}

export function hydrateRootConfig(): { config: RootConfig; persist: boolean } {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    logger.log('No config found in storage, using default config');
    return { config: defaultConfig, persist: true };
  }

  const loadedRaw = stored;
  if (parseJsonSafe(loadedRaw) === undefined) {
    if (!localStorage.getItem(CORRUPT_KEY)) {
      localStorage.setItem(CORRUPT_KEY, loadedRaw);
    }
    logger.error('Stored config is corrupt, archived to', CORRUPT_KEY);
    const backupRaw = localStorage.getItem(BACKUP_KEY);
    if (backupRaw && parseJsonSafe(backupRaw) !== undefined) {
      logger.warn('Self-healing corrupted storage from backup');
      localStorage.setItem(STORAGE_KEY, backupRaw);
      return hydrateFromRaw(backupRaw);
    }
    logger.error(
      'Running with default config in memory only; storage left untouched. Restore via config management import.'
    );
    return { config: defaultConfig, persist: false };
  }

  return hydrateFromRaw(loadedRaw);
}

function hydrateFromRaw(stored: string): {
  config: RootConfig;
  persist: boolean;
} {
  try {
    const parsed = JSON.parse(stored) as RootConfig;
    logger.log('Successfully parsed config from storage');

    let didBackfill = false;
    parsed.app.themes.forEach((theme) => {
      if (!theme.id) {
        theme.id = generateId();
        didBackfill = true;
        logger.log(`Generated new ID for theme: ${theme.name}`);
      }
    });

    const merged = deepMerge(defaultConfig, parsed);

    const presetIds = new Set(
      defaultConfig.app.themes.map((theme) => theme.id)
    );
    const userThemes =
      parsed.app?.themes?.filter((theme) => !presetIds.has(theme.id)) ?? [];
    const reconstructed: RootConfig = {
      ...merged,
      app: {
        ...merged.app,
        themes: [
          ...cloneConfig(defaultConfig.app.themes),
          ...userThemes.map((theme) => cloneConfig(theme)),
        ],
      },
    };

    logger.log('Successfully merged default config with user config');

    const first = RootConfigSchema.safeParse(reconstructed);
    if (first.success) {
      return { config: first.data, persist: didBackfill };
    }

    const stripped = stripInvalidPaths(reconstructed, first.error.issues);
    if (!stripped) throw first.error;

    const healed = deepMerge(defaultConfig, stripped.config);

    const second = RootConfigSchema.safeParse(healed);
    if (!second.success) throw first.error;

    if (!localStorage.getItem(CORRUPT_KEY)) {
      localStorage.setItem(CORRUPT_KEY, stored);
    }
    logger.warn('Reset invalid config paths to defaults', stripped.paths);
    return { config: second.data, persist: didBackfill };
  } catch (e) {
    logger.error('Failed to parse config, using defaults in memory', e);
    if (!localStorage.getItem(CORRUPT_KEY)) {
      localStorage.setItem(CORRUPT_KEY, stored);
    }
    return { config: defaultConfig, persist: false };
  }
}

const persistGate =
  (creator: ConfigCreator): ConfigCreator =>
  (set, get, store) =>
    creator(
      (partial, replace) => {
        const previous = get();
        set(partial, replace);
        const next = get();
        if (next === previous) return;
        persistPatch(previous, next);
        emitConfigChanged();
      },
      get,
      store
    );

function createConfigActions(set: Parameters<ConfigCreator>[0]): ConfigActions {
  return {
    replaceConfig: (config) => {
      set((draft) => {
        draft.version = config.version;
        draft.app = config.app;
        draft.widgets = config.widgets;
      });
    },
    setAppSetting: (key, value) => {
      set((draft) => {
        draft.app[key] = value;
      });
    },
    setWidgetSetting: (widget, key, value) => {
      set((draft) => {
        const widgets = draft.widgets as Record<string, unknown>;
        if (!widgets[widget]) {
          widgets[widget] = {};
        }
        (widgets[widget] as Record<string, unknown>)[key as string] = value;
      });
    },
    updateWidgetSettings: (widget, settings) => {
      set((draft) => {
        const widgets = draft.widgets as Record<string, unknown>;
        widgets[widget] = {
          ...((widgets[widget] as Record<string, unknown>) ?? {}),
          ...settings,
        };
      });
    },
    addTheme: (theme) => {
      set((draft) => {
        draft.app.themes.push(theme);
      });
    },
    updateTheme: (theme) => {
      set((draft) => {
        const index = draft.app.themes.findIndex((t) => t.id === theme.id);
        if (index !== -1) {
          draft.app.themes[index] = theme;
        }
      });
    },
    deleteTheme: (themeId) => {
      set((draft) => {
        const index = draft.app.themes.findIndex((t) => t.id === themeId);
        if (index !== -1) {
          draft.app.themes.splice(index, 1);
          if (draft.app.currentThemeId === themeId) {
            draft.app.currentThemeId = defaultConfig.app.currentThemeId;
          }
        }
      });
    },
    setWidgetVisibility: (widget, visible) => {
      set((draft) => {
        const widgets = draft.widgets as Record<string, unknown>;
        widgets[widget] = {
          ...((widgets[widget] as Record<string, unknown>) ?? {}),
          isVisible: visible,
        };
      });
    },
  };
}

const configCreator: ConfigCreator = (set) => {
  const hydrated = hydrateRootConfig();
  if (hydrated.persist) {
    persistConfig(hydrated.config);
  }
  return {
    ...hydrated.config,
    ...createConfigActions(set),
  };
};

export function createRootConfigStore() {
  return create<ConfigStore>()(
    subscribeWithSelector(immer(persistGate(configCreator)))
  );
}

export const useRootConfigStore = createRootConfigStore();

export const configActions: ConfigActions = {
  replaceConfig: (config) =>
    useRootConfigStore.getState().replaceConfig(config),
  setAppSetting: (key, value) =>
    useRootConfigStore.getState().setAppSetting(key, value),
  setWidgetSetting: (widget, key, value) =>
    useRootConfigStore.getState().setWidgetSetting(widget, key, value),
  updateWidgetSettings: (widget, settings) =>
    useRootConfigStore.getState().updateWidgetSettings(widget, settings),
  addTheme: (theme) => useRootConfigStore.getState().addTheme(theme),
  updateTheme: (theme) => useRootConfigStore.getState().updateTheme(theme),
  deleteTheme: (themeId) => useRootConfigStore.getState().deleteTheme(themeId),
  setWidgetVisibility: (widget, visible) =>
    useRootConfigStore.getState().setWidgetVisibility(widget, visible),
};

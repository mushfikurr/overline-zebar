import { create, StateCreator } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { type ZodIssue, type z } from 'zod';
import * as zebar from 'zebar';
import {
  AllWidgetSettings,
  RootConfig,
  Theme,
  WidgetSettingsMap,
} from './types';
import { defaultConfig } from './defaults/default-config';
import { generateId } from './utils/generateId';
import { logger } from './utils/logger';
import { pushNotice, resolveNotices } from './notices';
import { RootConfigSchema } from './zod-types';

export const STORAGE_KEY = 'overline-zebar-config';
const BACKUP_KEY = 'overline-zebar-config-backup';
const CORRUPT_KEY = 'overline-zebar-config-corrupted';
const selfId = crypto.randomUUID();
const pendingRepairs = new Set<string>();
let unsavedBase: RootConfig | null = null;

function writeStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    logger.error('Failed to write to localStorage', key, e);
    if (key === STORAGE_KEY) {
      pushNotice(
        'save-failed',
        'storage',
        "Your last change couldn't be saved because local storage is full or unavailable. It will be lost when the widget restarts."
      );
    }
    return false;
  }
}

function archiveCorrupt(raw: string): void {
  if (localStorage.getItem(CORRUPT_KEY) === raw) return;
  writeStorage(CORRUPT_KEY, raw);
}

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
  addTheme: (theme: Theme, index?: number) => void;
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
    isPlainObject(value) &&
    'version' in value &&
    isPlainObject(value.app) &&
    isPlainObject(value.widgets)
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
function persistConfig(config: RootConfig): boolean {
  const raw = JSON.stringify(config);
  if (typeof raw !== 'string' || raw === 'undefined' || raw.length < 2) {
    logger.error(
      'Refused to persist invalid config payload',
      typeof config,
      new Error('invalid persist payload').stack
    );
    return false;
  }

  const previous = localStorage.getItem(STORAGE_KEY);
  const previousParsed = parseJsonSafe(previous);
  if (typeof previous === 'string' && !isDataConfig(previousParsed)) {
    archiveCorrupt(previous);
    logger.error('Overwriting corrupted stored config:', previous);
  }

  if (
    previousParsed !== undefined &&
    !fastDeepEqual(previousParsed, defaultConfig) &&
    fastDeepEqual(config, defaultConfig)
  ) {
    logger.warn(
      'Overwriting valid user config with defaults; archiving previous config'
    );
    writeStorage(BACKUP_KEY, previous as string);
  }

  return writeStorage(STORAGE_KEY, raw);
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
    } else if (to[key] === undefined) {
      if (key in target) {
        delete target[key];
        changed = true;
      }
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

function valueAt(source: unknown, path: string[]): unknown {
  let node: unknown = source;
  for (const segment of path) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[segment];
  }
  return node;
}

function repairPath(
  target: Record<string, unknown>,
  next: unknown,
  path: string[]
): boolean {
  for (let depth = path.length - 1; depth > 0; depth -= 1) {
    const prefix = path.slice(0, depth);
    const replacement = valueAt(next, prefix);
    if (!Array.isArray(replacement)) continue;
    const parent = valueAt(target, prefix.slice(0, -1));
    const key = prefix[prefix.length - 1];
    if (!isPlainObject(parent) || key === undefined) return false;
    if (fastDeepEqual(valueAt(target, prefix), replacement)) return false;
    parent[key] = cloneConfig(replacement);
    return true;
  }
  const parent = valueAt(target, path.slice(0, -1));
  const key = path[path.length - 1];
  if (!isPlainObject(parent) || key === undefined) return false;
  const replacement = valueAt(next, path);
  if (fastDeepEqual(parent[key], replacement)) return false;
  parent[key] = cloneConfig(replacement);
  return true;
}

function applyRepairs(stored: RootConfig, next: ConfigStore): boolean {
  let changed = false;
  for (const path of pendingRepairs) {
    changed =
      repairPath(
        stored as unknown as Record<string, unknown>,
        next,
        path.split('.')
      ) || changed;
  }
  return changed;
}

function settleRepairs(saved: boolean, repairsPending: boolean) {
  if (!saved || !repairsPending) return;
  pendingRepairs.clear();
  resolveNotices(['reset-paths']);
}

function persistPatch(previous: ConfigStore, next: ConfigStore): boolean {
  const raw = localStorage.getItem(STORAGE_KEY);
  const stored = parseJsonSafe(raw);
  if (!isDataConfig(stored)) {
    const saved = persistConfig(stateData(next));
    if (saved) {
      pendingRepairs.clear();
      unsavedBase = null;
      resolveNotices(['reset-paths', 'save-failed', 'defaults-in-memory']);
    } else {
      unsavedBase ??= stateData(previous);
    }
    return saved;
  }

  const base = unsavedBase ?? previous;
  const storedIsDefault = fastDeepEqual(stored, defaultConfig);
  const repairsPending = pendingRepairs.size > 0;
  let changed = false;
  if (stored.version !== next.version) {
    stored.version = next.version;
    changed = true;
  }
  changed = mergeSlice(stored.app, base.app, next.app) || changed;
  changed = mergeSlice(stored.widgets, base.widgets, next.widgets) || changed;
  if (repairsPending) changed = applyRepairs(stored, next) || changed;
  if (!changed) {
    settleRepairs(true, repairsPending);
    if (unsavedBase) {
      unsavedBase = null;
      resolveNotices(['save-failed']);
    }
    return true;
  }

  if (!storedIsDefault && fastDeepEqual(stored, defaultConfig)) {
    logger.warn('Overwriting valid user config with defaults; archiving');
    writeStorage(BACKUP_KEY, raw as string);
  }
  const saved = writeStorage(STORAGE_KEY, JSON.stringify(stored));
  settleRepairs(saved, repairsPending);
  if (saved) {
    unsavedBase = null;
    resolveNotices(['save-failed']);
  } else {
    unsavedBase ??= stateData(previous);
  }
  return saved;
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
  const out = cloneConfig(value) as Record<string, unknown>;
  const arrayDrops: { parent: unknown[]; index: number }[] = [];
  const leafDeletes: { parent: Record<string, unknown>; key: string }[] = [];

  for (const rawPath of unique) {
    const target: (string | number)[] = [];
    let node: unknown = out;
    for (const seg of rawPath) {
      if (node === null || typeof node !== 'object') {
        target.length = 0;
        break;
      }
      target.push(seg);
      if (Array.isArray(node)) break;
      node = (node as Record<string, unknown>)[seg as string];
    }
    if (target.length === 0) continue;

    let parent: unknown = out;
    for (const seg of target.slice(0, -1)) {
      if (parent === null || typeof parent !== 'object') {
        parent = undefined;
        break;
      }
      parent = (parent as Record<string, unknown>)[seg as string];
    }
    if (parent === null || typeof parent !== 'object') continue;

    const last = target[target.length - 1] as string;
    if (Array.isArray(parent)) {
      arrayDrops.push({ parent, index: Number(last) });
    } else {
      leafDeletes.push({
        parent: parent as Record<string, unknown>,
        key: last,
      });
    }
  }

  for (const { parent, key } of leafDeletes) {
    delete parent[key];
  }
  const done = new Set<unknown[]>();
  for (const { parent } of arrayDrops) {
    if (done.has(parent)) continue;
    done.add(parent);
    const indexes = arrayDrops
      .filter((d) => d.parent === parent)
      .map((d) => d.index);
    for (const index of [...new Set(indexes)].sort((a, b) => b - a)) {
      if (Number.isInteger(index) && index >= 0 && index < parent.length) {
        parent.splice(index, 1);
      }
    }
  }

  return { config: out as T, paths: unique.map((p) => p.join('.')) };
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
  void zebar
    .currentWidget()
    .tauriWindow.emit('config-changed', { from: selfId })
    .catch(() => {});
}

// Deliberately skips the persist gate: the config is already in storage,
// so there is nothing to write or broadcast.
export function applyRemoteConfig(config: RootConfig) {
  useRootConfigStore.setState(config);
}

export function hydrateRootConfig(): { config: RootConfig; persist: boolean } {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    logger.log('No config found in storage, using default config');
    return { config: defaultConfig, persist: true };
  }

  const loadedRaw = stored;
  if (parseJsonSafe(loadedRaw) === undefined) {
    archiveCorrupt(loadedRaw);
    logger.error('Stored config is corrupt, archived to', CORRUPT_KEY);
    const backupRaw = localStorage.getItem(BACKUP_KEY);
    if (backupRaw && parseJsonSafe(backupRaw) !== undefined) {
      logger.warn('Self-healing corrupted storage from backup');
      writeStorage(STORAGE_KEY, backupRaw);
      return hydrateFromRaw(backupRaw);
    }
    logger.error(
      'Running with default config in memory only; storage left untouched. Restore via config management import.'
    );
    pushNotice('defaults-in-memory', 'storage', DEFAULTS_IN_MEMORY_MESSAGE);
    return { config: defaultConfig, persist: false };
  }

  return hydrateFromRaw(loadedRaw);
}

const DEFAULTS_IN_MEMORY_MESSAGE =
  "Your saved config couldn't be read, so defaults are loaded for now. Nothing has been overwritten. Go to Config Management and import a config file to restore your settings.";

function resetPathsNoticeMessage(paths: string[]): string {
  const shown = paths.slice(0, 3).join(', ');
  const more = paths.length > 3 ? ` and ${paths.length - 3} more` : '';
  return `Reset ${paths.length} invalid setting${
    paths.length === 1 ? '' : 's'
  } to defaults: ${shown}${more}. A copy of the original config is kept in local storage.`;
}

function hydrateFromRaw(stored: string): {
  config: RootConfig;
  persist: boolean;
} {
  try {
    const parsed = JSON.parse(stored) as z.input<typeof RootConfigSchema>;
    logger.log('Successfully parsed config from storage');

    let didBackfill = false;
    const rawThemes: unknown = parsed.app?.themes;
    const storedThemes: unknown[] = Array.isArray(rawThemes) ? rawThemes : [];
    for (const theme of storedThemes) {
      if (!isPlainObject(theme) || theme.id) continue;
      theme.id = generateId();
      didBackfill = true;
      logger.log(`Generated new ID for theme: ${theme.name}`);
    }

    const presetIds = new Set(
      defaultConfig.app.themes.map((theme) => theme.id)
    );
    const userThemes = storedThemes.filter(
      (theme) => !(isPlainObject(theme) && presetIds.has(theme.id as string))
    );
    const input = {
      ...parsed,
      app: {
        ...parsed.app,
        themes: [
          ...cloneConfig(defaultConfig.app.themes),
          ...userThemes.map((theme) => cloneConfig(theme)),
        ],
      },
    };

    const first = RootConfigSchema.safeParse(input);
    if (first.success) {
      return { config: first.data, persist: didBackfill };
    }

    const stripped = stripInvalidPaths(input, first.error.issues);
    if (!stripped) throw first.error;

    const second = RootConfigSchema.safeParse(stripped.config);
    if (!second.success) throw first.error;

    archiveCorrupt(stored);
    logger.warn('Reset invalid config paths to defaults', stripped.paths);
    for (const path of stripped.paths) {
      if (path) pendingRepairs.add(path);
    }
    pushNotice(
      'reset-paths',
      stripped.paths.join(','),
      resetPathsNoticeMessage(stripped.paths)
    );
    return { config: second.data, persist: didBackfill };
  } catch (e) {
    logger.error('Failed to parse config, using defaults in memory', e);
    archiveCorrupt(stored);
    pushNotice('defaults-in-memory', 'storage', DEFAULTS_IN_MEMORY_MESSAGE);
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
        if (!persistPatch(previous, next)) return;
        emitConfigChanged();
      },
      get,
      store
    );

function createConfigActions(set: Parameters<ConfigCreator>[0]): ConfigActions {
  return {
    replaceConfig: (config) => {
      resolveNotices(['reset-paths', 'defaults-in-memory']);
      set((draft) => {
        draft.version = config.version;
        draft.app = cloneConfig(config.app);
        draft.widgets = cloneConfig(config.widgets);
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
    addTheme: (theme, index) => {
      set((draft) => {
        if (index === undefined) {
          draft.app.themes.push(theme);
        } else {
          draft.app.themes.splice(index, 0, theme);
        }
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
  addTheme: (theme, index) =>
    useRootConfigStore.getState().addTheme(theme, index),
  updateTheme: (theme) => useRootConfigStore.getState().updateTheme(theme),
  deleteTheme: (themeId) => useRootConfigStore.getState().deleteTheme(themeId),
  setWidgetVisibility: (widget, visible) =>
    useRootConfigStore.getState().setWidgetVisibility(widget, visible),
};

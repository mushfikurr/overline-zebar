import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { useStoreWithEqualityFn } from 'zustand/traditional';
import { RootConfig, WidgetSettingsMap } from '../types';
import { defaultConfig } from '../defaults/default-config';
import { configActions, ConfigStore, useRootConfigStore } from '../store';

export function useConfigSelector<T>(selector: (s: ConfigStore) => T): T {
  return useStoreWithEqualityFn(useRootConfigStore, selector, fastDeepEqual);
}

export function useAppSetting<
  K extends Exclude<keyof RootConfig['app'], 'themes'>,
>(key: K) {
  const value = useConfigSelector((s) => s.app[key]);
  const [isDefault, reset] = useAppSettingDefaults([key]);

  const setValue = (v: RootConfig['app'][K]) =>
    configActions.setAppSetting(key, v);

  return [value, setValue, isDefault, reset] as const;
}

export function useWidgetSetting<
  W extends keyof WidgetSettingsMap,
  K extends keyof WidgetSettingsMap[W],
>(
  widgetName: W,
  key: K
): [
  WidgetSettingsMap[W][K],
  (value: WidgetSettingsMap[W][K]) => void,
  boolean,
  () => void,
] {
  const value = useConfigSelector(
    (s) =>
      (s.widgets[widgetName] as Record<string, unknown> | undefined)?.[
        key as string
      ] as WidgetSettingsMap[W][K]
  );
  const [isDefault, reset] = useWidgetSettingDefaults(widgetName, [key]);

  const setValue = (v: WidgetSettingsMap[W][K]) => {
    configActions.setWidgetSetting(widgetName, key, v);
  };

  return [value, setValue, isDefault, reset];
}

export function useAppSettingDefaults(
  keys: readonly Exclude<keyof RootConfig['app'], 'themes'>[]
): [boolean, () => void] {
  const isDefault = useConfigSelector((s) =>
    keys.every((key) => fastDeepEqual(s.app[key], defaultConfig.app[key]))
  );

  const reset = () => {
    for (const key of keys) {
      configActions.setAppSetting(key, defaultConfig.app[key]);
    }
  };

  return [isDefault, reset];
}

export function useWidgetSettingDefaults<
  W extends keyof WidgetSettingsMap,
  K extends keyof WidgetSettingsMap[W],
>(widgetName: W, keys: readonly K[]): [boolean, () => void] {
  const isDefault = useConfigSelector((s) => {
    const current = s.widgets[widgetName] as
      | Record<string, unknown>
      | undefined;
    const defaults = defaultConfig.widgets[widgetName] as
      | Record<string, unknown>
      | undefined;
    return keys.every((key) =>
      fastDeepEqual(current?.[key as string], defaults?.[key as string])
    );
  });

  const reset = () => {
    const defaults = defaultConfig.widgets[widgetName] as
      | Record<string, unknown>
      | undefined;
    for (const key of keys) {
      configActions.setWidgetSetting(
        widgetName,
        key,
        defaults?.[key as string] as WidgetSettingsMap[W][K]
      );
    }
  };

  return [isDefault, reset];
}

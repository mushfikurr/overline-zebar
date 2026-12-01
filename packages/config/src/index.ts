export { ConfigEffects, ConfigProvider } from './ConfigEffects';
export { defaultConfig } from './defaults/default-config';
export { defaultTheme } from './defaults/theme-presets';
export { configActions, hydrateRootConfig } from './store';
export {
  useAppSetting,
  useAppSettingDefaults,
  useConfigSelector,
  useWidgetSetting,
  useWidgetSettingDefaults,
} from './hooks/useConfig';
export { useConfigState } from './hooks/useConfigContext';
export { useManageRootConfig } from './hooks/useManageRootConfig';
export { useThemePreview } from './hooks/useThemePreview';
export { useThemes } from './hooks/useThemes';
export { useSystemThemeSync } from './hooks/useSystemThemeSync';
export { generateThemeFromColor } from './utils/theme-generator';
export { generateId } from './utils/generateId';
export type {
  AllWidgetSettings,
  AppSettings,
  LabelColor,
  MainWidgetSettings,
  ProviderSettings,
  RootConfig,
  ScriptLauncherWidgetSettings,
  Theme,
  Threshold,
  WidgetSettingsMap,
} from './types';

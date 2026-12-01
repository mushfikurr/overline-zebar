import { z } from 'zod';

const SystrayIconSchema = z.string();

export const ThemeSchema = z.object({
  id: z.string(),
  name: z.string(),
  colors: z.record(z.string()),
});

export const LabelColorSchema = z.union([
  z.literal('--danger'),
  z.literal('--warning'),
  z.literal('--text'),
]);

export const BaseWidgetSettingsSchema = z.object({
  isVisible: z.boolean().optional(),
  alwaysOn: z.boolean().optional(),
});

export const ThresholdSchema = z.object({
  id: z.string(),
  min: z.number(),
  max: z.number(),
  labelColor: LabelColorSchema,
});

export const AppSettingsSchema = z.object({
  useAutoTiling: z.boolean().default(false),
  zebarWebsocketUri: z.string().default('ws://localhost:6123'),
  themes: z.array(ThemeSchema),
  currentThemeId: z.string().default('default'),
  radius: z.string().default('0.5rem'),
  windowEffect: z.string().default('none'),
  fontFamily: z.string().default('Geist Mono'),
  systemThemeSync: z.boolean().default(false),
  lightThemeId: z.string().nullable().default('latte'),
  darkThemeId: z.string().nullable().default('default'),
});

export const ProviderSettingsSchema = z.object({
  cpu: z.boolean().default(true),
  memory: z.boolean().default(true),
  weather: z.boolean().default(true),
  battery: z.boolean().default(true),
});

export const MainWidgetSettingsSchema = BaseWidgetSettingsSchema.extend({
  mediaMaxWidth: z.string().default('400'),
  weatherThresholds: z.array(ThresholdSchema).default([
    { id: 'weather-1', min: -40, max: 0, labelColor: '--danger' },
    { id: 'weather-2', min: 0, max: 15, labelColor: '--text' },
    { id: 'weather-3', min: 15, max: 25, labelColor: '--warning' },
    { id: 'weather-4', min: 25, max: 60, labelColor: '--danger' },
  ]),
  weatherUnit: z
    .union([z.literal('celsius'), z.literal('fahrenheit')])
    .default('celsius'),
  weatherLatitude: z.number().nullable().default(null),
  weatherLongitude: z.number().nullable().default(null),
  pinnedSystrayIcons: z.array(SystrayIconSchema).default([]),
  showSystray: z.boolean().default(true),
  marginX: z.number().default(0),
  paddingLeft: z.number().default(4),
  paddingRight: z.number().default(4),
  dynamicWorkspaceIndicator: z.boolean().default(false),
  timeFormat: z.string().default('EEE d MMM t'),
  timeLocale: z.string().default('en-GB'),
  providers: ProviderSettingsSchema.default({}),
  systemStatThresholds: z.array(ThresholdSchema).default([
    { id: 'stat-1', min: 0, max: 70, labelColor: '--text' },
    { id: 'stat-2', min: 70, max: 85, labelColor: '--warning' },
    { id: 'stat-3', min: 85, max: 100, labelColor: '--danger' },
  ]),
  batteryThresholds: z.array(ThresholdSchema).default([
    { id: 'battery-1', min: 0, max: 20, labelColor: '--danger' },
    { id: 'battery-2', min: 20, max: 60, labelColor: '--warning' },
    { id: 'battery-3', min: 60, max: 100, labelColor: '--text' },
  ]),
  useInlineStats: z.boolean().default(false),
});

export const LauncherCommandSchema = z.object({
  id: z.string(),
  command: z.string(),
  args: z.array(z.string()),
  title: z.string(),
  icon: z.string().optional(),
});

export const ScriptLauncherWidgetSettingsSchema =
  BaseWidgetSettingsSchema.extend({
    applications: z.array(LauncherCommandSchema).default([]),
  });

export const AllWidgetSettingsSchema = z.object({
  main: MainWidgetSettingsSchema.default({}),
  'script-launcher': ScriptLauncherWidgetSettingsSchema.default({}),
  'config-widget': BaseWidgetSettingsSchema.default({}),
});

export const RootConfigSchema = z.object({
  version: z.number().default(1),
  app: AppSettingsSchema,
  widgets: AllWidgetSettingsSchema.default({}),
});

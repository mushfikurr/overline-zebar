import {
  catppuccinThemes,
  defaultTheme,
  nordLightTheme,
  nordTheme,
} from './theme-presets';
import { RootConfigSchema } from '../zod-types';
import { RootConfig } from '../types';

export const defaultConfig: RootConfig = RootConfigSchema.parse({
  app: {
    themes: [defaultTheme, ...catppuccinThemes, nordTheme, nordLightTheme],
  },
});

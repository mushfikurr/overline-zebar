import { useCallback, useMemo } from 'react';
import { Theme } from '../types';
import { generateId } from '../utils/generateId';
import { defaultConfig } from '../defaults/default-config';
import { configActions } from '../store';
import { useConfigSelector } from './useConfig';

export function useThemes() {
  const themes = useConfigSelector((s) => s.app.themes);
  const currentThemeId = useConfigSelector((s) => s.app.currentThemeId);

  const activeTheme = themes.find((t) => t.id === currentThemeId);

  const defaultThemeIds = useMemo(
    () => defaultConfig.app.themes.map((t) => t.id),
    []
  );

  const isDefault = useCallback(
    (themeId: string) => {
      return defaultThemeIds.includes(themeId);
    },
    [defaultThemeIds]
  );

  const setActiveTheme = useCallback((themeId: string) => {
    configActions.setAppSetting('currentThemeId', themeId);
  }, []);

  const addTheme = useCallback((themeData: Omit<Theme, 'id'>): Theme => {
    const newTheme = { ...themeData, id: generateId() };
    configActions.addTheme(newTheme);
    return newTheme;
  }, []);

  const updateTheme = useCallback((theme: Theme) => {
    configActions.updateTheme(theme);
  }, []);

  const deleteTheme = useCallback((themeId: string) => {
    configActions.deleteTheme(themeId);
  }, []);

  return {
    themes,
    activeTheme,
    isDefault,
    setActiveTheme,
    addTheme,
    updateTheme,
    deleteTheme,
  };
}

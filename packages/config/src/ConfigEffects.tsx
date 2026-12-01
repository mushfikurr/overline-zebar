import React, { useEffect } from 'react';
import { useConfigSelector } from './hooks/useConfig';
import { useWindowEffects } from './hooks/useWindowEffects';
import { useConfigSync } from './ipc/hooks/useConfigSync';
import { useThemePreviewIpc } from './ipc/hooks/useThemePreviewIpc';
import { withDerivedThemeColors } from './utils/theme-colors';

export const ConfigEffects: React.FC<{
  children?: React.ReactNode;
}> = ({ children }) => {
  useThemePreviewIpc();
  useConfigSync();

  useWindowEffects();

  const radius = useConfigSelector((s) => s.app.radius);
  const fontFamily = useConfigSelector((s) => s.app.fontFamily);
  const activeThemeColors = useConfigSelector(
    (s) =>
      s.app.themes.find((t) => t.id === s.app.currentThemeId)?.colors ?? null
  );

  // Sync radius changes to the document to ALL widgets
  useEffect(() => {
    document.documentElement.style.setProperty('--radius', radius);
  }, [radius]);

  // Sync font family changes to the document to ALL widgets
  useEffect(() => {
    if (fontFamily) {
      document.documentElement.style.setProperty(
        '--font-mono',
        `'${fontFamily.replace(/'/g, "\\'")}'`
      );
    }
  }, [fontFamily]);

  // Sync active theme colors change to the document to ALL widgets.
  // Fires only when the resolved colors actually change content-wise,
  // never on unrelated config edits.
  useEffect(() => {
    if (activeThemeColors) {
      const colors = withDerivedThemeColors(activeThemeColors);
      Object.entries(colors).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, value);
      });
    }
  }, [activeThemeColors]);

  return <>{children}</>;
};

export const ConfigProvider = ConfigEffects;

import { useEffect } from 'react';
import { Effect } from '@tauri-apps/api/window';
import * as zebar from 'zebar';
import { RootConfig } from '../types';
import { useConfigSelector } from './useConfig';
import { parseHexColor } from '../utils/parseHexColor';
import { createWindowEffectsQueue } from '../utils/windowEffectsQueue';

const requestWindowEffects = createWindowEffectsQueue();

const effectMap: Record<string, Effect[]> = {
  acrylic: [Effect.Acrylic],
  blur: [Effect.Blur],
  mica: [Effect.Mica],
  none: [],
};

const DEFAULT_EFFECT: Effect[] = [];
const DEFAULT_COLOR = '#1e2228e0';

function resolveEffects(name: string): Effect[] {
  return effectMap[name] ?? DEFAULT_EFFECT;
}

function resolveBackgroundColor(app: RootConfig['app']): string {
  const theme = app.themes.find((t) => t.id === app.currentThemeId);
  return theme?.colors['--background'] ?? DEFAULT_COLOR;
}

export function useWindowEffects() {
  const windowEffect = useConfigSelector((s) => s.app.windowEffect);

  const backgroundColor = useConfigSelector((s) =>
    resolveBackgroundColor(s.app)
  );

  useEffect(() => {
    const effects = resolveEffects(windowEffect);
    const color = parseHexColor(backgroundColor);
    const tauriWindow = zebar.currentWidget().tauriWindow;

    return requestWindowEffects(
      () => tauriWindow.clearEffects(),
      effects.length > 0
        ? () => tauriWindow.setEffects({ effects, color })
        : undefined
    );
  }, [windowEffect, backgroundColor]);
}

import { useEffect } from 'react';
import { Effect } from '@tauri-apps/api/window';
import * as zebar from 'zebar';
import { RootConfig } from '../types';
import { useConfigSelector } from './useConfig';
import { parseHexColor } from '../utils/parseHexColor';
import { createWindowEffectsQueue } from '../utils/windowEffectsQueue';

// Module-level on purpose: the queue keeps requests ordered even when
// React unmounts and remounts the hook, which Strict Mode does in dev.
const requestWindowEffects = createWindowEffectsQueue();

const effectMap: Record<string, Effect[]> = {
  acrylic: [Effect.Acrylic],
  blur: [Effect.Blur],
  mica: [Effect.Mica],
  none: [],
};

// A name we don't know about just means "no effect". These are
// experimental, so I'd rather do nothing than guess.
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

    // Always clear first: one effect doesn't unset another (acrylic,
    // blur and mica use different Windows mechanisms) and setEffects([])
    // doesn't remove an existing backdrop, so 'none' needs clearEffects.
    return requestWindowEffects(
      () => tauriWindow.clearEffects(),
      effects.length > 0
        ? () => tauriWindow.setEffects({ effects, color })
        : undefined
    );
  }, [windowEffect, backgroundColor]);
}

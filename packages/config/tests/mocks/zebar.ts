import { vi } from 'vitest';
import type { Event } from '@tauri-apps/api/event';

export const tauriEmit =
  vi.fn<(event: string, payload: { source: string; from: string }) => void>();
export const tauriUnlisten = vi.fn();
export const tauriListen = vi.fn(
  (_event: string, _listener: (event: Event<unknown>) => void) =>
    Promise.resolve(tauriUnlisten)
);

export const currentWidget = vi.fn(() => ({
  tauriWindow: {
    emit: tauriEmit,
    listen: tauriListen,
  },
}));

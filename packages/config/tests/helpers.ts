import { vi } from 'vitest';
import {
  cloneConfig,
  createRootConfigStore,
  type ConfigStore,
} from '../src/store';
import { defaultConfig } from '../src/defaults/default-config';
import type { RootConfig } from '../src/types';

type StoreExports = typeof import('../src/store');

export const STORAGE_KEY = 'overline-zebar-config';
export const BACKUP_KEY = 'overline-zebar-config-backup';
export const CORRUPT_KEY = 'overline-zebar-config-corrupted';

const defaultConfigSnapshot = cloneConfig(defaultConfig);

export { defaultConfigSnapshot };

export async function flush(ticks = 30): Promise<void> {
  for (let i = 0; i < ticks; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

export async function freshStore() {
  const mod = await import('../src/store');
  return mod.createRootConfigStore();
}

export async function freshStoreModule(): Promise<StoreExports> {
  vi.resetModules();
  return import('../src/store');
}

export function persistedConfigRaw(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function persistedConfigParsed(): Record<string, unknown> | null {
  const raw = persistedConfigRaw();
  if (raw === null) return null;
  return JSON.parse(raw) as Record<string, unknown>;
}

export function stateData(store: { getState: () => ConfigStore }): RootConfig {
  const { version, app, widgets } = store.getState();
  return { version, app, widgets } as unknown as RootConfig;
}

export function v1Fixture(
  mutate: (config: RootConfig) => void = () => {}
): RootConfig {
  const fixture = cloneConfig(defaultConfigSnapshot);
  mutate(fixture);
  return fixture;
}

export { createRootConfigStore };

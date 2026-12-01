import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultConfigSnapshot } from './helpers';

type StoreModule = typeof import('../src/store');
type ConfigModule = typeof import('../src/hooks/useConfig');
type ContextModule = typeof import('../src/hooks/useConfigContext');

let storeModule: StoreModule;
let configModule: ConfigModule;
let contextModule: ContextModule;

beforeEach(async () => {
  vi.resetModules();
  storeModule = await import('../src/store');
  configModule = await import('../src/hooks/useConfig');
  contextModule = await import('../src/hooks/useConfigContext');
});

describe('useAppSetting tuple parity', () => {
  it('exposes [value, setValue, isDefault, reset]', () => {
    const { result } = renderHook(() => configModule.useAppSetting('radius'));

    expect(result.current).toHaveLength(4);
    expect(result.current[0]).toBe(defaultConfigSnapshot.app.radius);
    expect(typeof result.current[1]).toBe('function');
    expect(result.current[2]).toBe(true);
    expect(typeof result.current[3]).toBe('function');

    act(() => {
      result.current[1]('1.5rem');
    });
    expect(result.current[0]).toBe('1.5rem');
    expect(result.current[2]).toBe(false);

    act(() => {
      result.current[3]();
    });
    expect(result.current[0]).toBe(defaultConfigSnapshot.app.radius);
    expect(result.current[2]).toBe(true);
  });
});

describe('useWidgetSetting tuple parity', () => {
  it('exposes [value, setValue, isDefault, reset] for widget keys', () => {
    const { result } = renderHook(() =>
      configModule.useWidgetSetting('main', 'systemStatThresholds')
    );

    expect(result.current).toHaveLength(4);
    expect(result.current[0]).toEqual(
      defaultConfigSnapshot.widgets.main.systemStatThresholds
    );
    expect(typeof result.current[1]).toBe('function');
    expect(result.current[2]).toBe(true);
    expect(typeof result.current[3]).toBe('function');

    act(() => {
      result.current[1]([]);
    });
    expect(result.current[0]).toEqual([]);
    expect(result.current[2]).toBe(false);

    act(() => {
      result.current[3]();
    });
    expect(result.current[0]).toEqual(
      defaultConfigSnapshot.widgets.main.systemStatThresholds
    );
    expect(result.current[2]).toBe(true);
  });
});

describe('useConfigState parity', () => {
  it('returns the full RootConfig slices', () => {
    const { result } = renderHook(() => contextModule.useConfigState());

    expect(Object.keys(result.current).sort()).toEqual([
      'app',
      'version',
      'widgets',
    ]);
  });
});

describe('useConfigSelector parity', () => {
  it('useConfigSelector returns the selected slice and tracks changes', () => {
    const { result } = renderHook(() =>
      configModule.useConfigSelector((s) => s.app.radius)
    );

    expect(result.current).toBe(defaultConfigSnapshot.app.radius);

    act(() => {
      storeModule.configActions.setAppSetting('radius', '17px');
    });
    expect(result.current).toBe('17px');
  });
});

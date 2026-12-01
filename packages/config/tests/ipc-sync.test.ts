import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { STORAGE_KEY, flush, v1Fixture } from './helpers';
import { tauriEmit, tauriListen, tauriUnlisten } from './mocks/zebar';
import { useConfigSync } from '../src/ipc/hooks/useConfigSync';
import { stateData, useRootConfigStore } from '../src/store';

it('ignores own events and applies remote configs without persisting or emitting', async () => {
  vi.clearAllMocks();
  const { unmount } = renderHook(useConfigSync);
  act(() => useRootConfigStore.getState().setAppSetting('radius', '2rem'));
  await vi.waitFor(() => expect(tauriEmit).toHaveBeenCalledTimes(1));
  const payload = tauriEmit.mock.calls[0][1];
  const listen = tauriListen.mock.calls[0][1];
  const fixture = v1Fixture((config) => {
    config.app.radius = '3rem';
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(fixture));
  const write = vi.spyOn(Storage.prototype, 'setItem');
  tauriEmit.mockClear();
  try {
    const before = useRootConfigStore.getState();
    act(() => listen({ event: 'config-changed', id: 0, payload }));
    expect(useRootConfigStore.getState()).toBe(before);
    for (const remote of [{ source: 'v2', from: 'other-window' }, undefined]) {
      act(() => listen({ event: 'config-changed', id: 0, payload: remote }));
      expect(useRootConfigStore.getState()).not.toBe(before);
      expect(useRootConfigStore.getState()).toMatchObject(fixture);
      expect(useRootConfigStore.getState().replaceConfig).toBe(
        before.replaceConfig
      );
    }
    const converged = useRootConfigStore.getState();
    act(() => converged.setAppSetting('radius', converged.app.radius));
    expect(useRootConfigStore.getState()).toBe(converged);
    await flush(3);
    expect(write).not.toHaveBeenCalled();
    expect(tauriEmit).not.toHaveBeenCalled();
    expect(tauriListen).toHaveBeenCalledTimes(1);
    unmount();
    await Promise.resolve();
    expect(tauriUnlisten).toHaveBeenCalledTimes(1);
  } finally {
    write.mockRestore();
  }
});

it('applies each remote change exactly once and skips redundant applies', async () => {
  vi.clearAllMocks();
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(stateData(useRootConfigStore.getState()))
  );
  const { unmount } = renderHook(useConfigSync);
  const notified = vi.fn();
  const unsubscribe = useRootConfigStore.subscribe(notified);
  await flush(2);
  expect(notified).toHaveBeenCalledTimes(0);

  const listen = tauriListen.mock.calls[0][1];
  const remote = { source: 'v2', from: 'other-window' };
  const changed = v1Fixture((config) => {
    config.app.radius = '5rem';
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));

  act(() => listen({ event: 'config-changed', id: 0, payload: remote }));
  expect(notified).toHaveBeenCalledTimes(1);
  expect(useRootConfigStore.getState().app.radius).toBe('5rem');
  const applied = useRootConfigStore.getState();

  act(() => listen({ event: 'config-changed', id: 0, payload: remote }));
  expect(notified).toHaveBeenCalledTimes(1);
  expect(useRootConfigStore.getState()).toBe(applied);

  unsubscribe();
  unmount();
});

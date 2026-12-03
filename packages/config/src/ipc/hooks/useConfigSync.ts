import { useEffect } from 'react';
import * as zebar from 'zebar';
import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import {
  STORAGE_KEY,
  applyRemoteConfig,
  hydrateRootConfig,
  isOwnEvent,
  stateData,
  useRootConfigStore,
} from '../../store';
import { logger } from '../../utils/logger';

export function useConfigSync() {
  useEffect(() => {
    let alive = true;
    const applyRemote = () => {
      const { config } = hydrateRootConfig();
      const current = useRootConfigStore.getState();
      if (fastDeepEqual(stateData(current), config)) return;
      applyRemoteConfig(config);
    };
    const unlisten = zebar
      .currentWidget()
      .tauriWindow.listen('config-changed', (event) => {
        if (isOwnEvent(event?.payload)) return;
        try {
          applyRemote();
        } catch (e) {
          logger.error('Config resync failed', e);
        }
      });
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      try {
        applyRemote();
      } catch (e) {
        logger.error('Config resync failed', e);
      }
    };
    window.addEventListener('storage', onStorage);
    const registered = unlisten.then((stop) => {
      if (alive) applyRemote();
      return stop;
    });
    return () => {
      alive = false;
      window.removeEventListener('storage', onStorage);
      void registered.then((stop) => stop());
    };
  }, []);
}

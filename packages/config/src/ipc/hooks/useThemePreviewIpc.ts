import { useEffect } from 'react';
import * as zebar from 'zebar';
import {
  listenForThemePreviewRevert,
  listenForThemePreviewUpdate,
} from '../callbacks/theme-preview';
import { useRootConfigStore } from '../../store';

export const useThemePreviewIpc = () => {
  useEffect(() => {
    const window = zebar.currentWidget().tauriWindow;
    const unlisteners = [
      window.listen('theme-preview-update', listenForThemePreviewUpdate),
      window.listen('theme-preview-revert', () =>
        listenForThemePreviewRevert(useRootConfigStore.getState())
      ),
    ];
    return () => {
      unlisteners.forEach((l) => l.then((f) => f()));
    };
  }, []);
};

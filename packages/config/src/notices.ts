import { create } from 'zustand';

export type ConfigNoticeKind =
  | 'reset-paths'
  | 'defaults-in-memory'
  | 'save-failed';

export interface ConfigNotice {
  id: string;
  kind: ConfigNoticeKind;
  message: string;
}

interface NoticesState {
  notices: ConfigNotice[];
  dismiss: (id: string) => void;
  clear: () => void;
}

const dismissed = new Set<string>();

export const useConfigNotices = create<NoticesState>((set) => ({
  notices: [],
  dismiss: (id) => {
    dismissed.add(id);
    set((state) => ({ notices: state.notices.filter((n) => n.id !== id) }));
  },
  clear: () => {
    dismissed.clear();
    set({ notices: [] });
  },
}));

export function pushNotice(
  kind: ConfigNoticeKind,
  key: string,
  message: string
) {
  const id = `${kind}:${key}`;
  if (dismissed.has(id)) return;
  useConfigNotices.setState((state) =>
    state.notices.some((n) => n.id === id)
      ? state
      : { notices: [...state.notices, { id, kind, message }] }
  );
}

export function resolveNotices(kinds: readonly ConfigNoticeKind[]) {
  useConfigNotices.setState((state) => ({
    notices: state.notices.filter((n) => !kinds.includes(n.kind)),
  }));
}

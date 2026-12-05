const listeners = new Set<() => void>();

window.matchMedia = ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: (_type: string, listener: () => void) => {
    listeners.add(listener);
  },
  removeEventListener: (_type: string, listener: () => void) => {
    listeners.delete(listener);
  },
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

export {};

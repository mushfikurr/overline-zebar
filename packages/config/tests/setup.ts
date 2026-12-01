import { beforeEach } from 'vitest';

type ChannelEvent = { data: unknown };

class TestBroadcastChannel {
  static instances = new Map<string, Map<number, TestBroadcastChannel>>();
  static nextId = 1;

  id = TestBroadcastChannel.nextId++;
  name: string;
  onmessage: ((event: ChannelEvent) => void) | null = null;
  onmessageerror: ((event: ChannelEvent) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(name: string) {
    this.name = name;
    let byId = TestBroadcastChannel.instances.get(name);
    if (!byId) {
      byId = new Map<number, TestBroadcastChannel>();
      TestBroadcastChannel.instances.set(name, byId);
    }
    byId.set(this.id, this);
  }

  postMessage(data: unknown): void {
    const targets = [
      ...(TestBroadcastChannel.instances.get(this.name)?.values() ?? []),
    ];
    for (const target of targets) {
      if (target.id === this.id) continue;
      setTimeout(() => {
        if (!TestBroadcastChannel.instances.get(this.name)?.has(target.id)) {
          return;
        }
        const payload = JSON.parse(JSON.stringify(data));
        target.onmessage?.({ data: payload });
      }, 0);
    }
  }

  close(): void {
    TestBroadcastChannel.instances.get(this.name)?.delete(this.id);
  }
}

Object.defineProperty(globalThis, 'BroadcastChannel', {
  configurable: true,
  writable: true,
  value: TestBroadcastChannel,
});

beforeEach(() => {
  TestBroadcastChannel.instances.clear();
  localStorage.clear();
});

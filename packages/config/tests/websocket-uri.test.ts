import { describe, expect, it } from 'vitest';
import { isValidWebSocketUri } from '../src/utils/validateWebSocketUri';

describe('isValidWebSocketUri', () => {
  it('accepts ws and wss URIs with a hostname', () => {
    expect(isValidWebSocketUri('ws://localhost:6123')).toBe(true);
    expect(isValidWebSocketUri('wss://example.com/socket')).toBe(true);
    expect(isValidWebSocketUri('ws://127.0.0.1:6123/')).toBe(true);
    expect(isValidWebSocketUri('ws://[::1]:6123')).toBe(true);
  });

  it('rejects anything that is not a complete ws or wss URI', () => {
    expect(isValidWebSocketUri('')).toBe(false);
    expect(isValidWebSocketUri('w')).toBe(false);
    expect(isValidWebSocketUri('ws')).toBe(false);
    expect(isValidWebSocketUri('ws:')).toBe(false);
    expect(isValidWebSocketUri('ws://')).toBe(false);
    expect(isValidWebSocketUri('localhost:6123')).toBe(false);
    expect(isValidWebSocketUri('http://localhost:6123')).toBe(false);
    expect(isValidWebSocketUri('ws://localhost:6123 x')).toBe(false);
  });
});

export function isValidWebSocketUri(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return (
    (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') &&
    parsed.hostname !== ''
  );
}

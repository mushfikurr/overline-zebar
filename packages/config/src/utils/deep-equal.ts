import fastDeepEqual from 'fast-deep-equal/es6/index.js';

export function deepEqual(a: unknown, b: unknown): boolean {
  return fastDeepEqual(a, b);
}

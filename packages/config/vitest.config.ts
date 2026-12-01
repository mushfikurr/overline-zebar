import { fileURLToPath } from 'node:url';

export default {
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: [
      {
        find: /^zebar$/,
        replacement: fileURLToPath(
          new URL('./tests/mocks/zebar.ts', import.meta.url)
        ),
      },
    ],
  },
};

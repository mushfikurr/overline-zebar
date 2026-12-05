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
        find: /^@\/(.*)$/,
        replacement: fileURLToPath(
          new URL('../../widgets/config-widget/src/$1', import.meta.url)
        ),
      },
      {
        find: /^@overline-zebar\/ui$/,
        replacement: fileURLToPath(
          new URL('../ui/src/index.ts', import.meta.url)
        ),
      },
      {
        find: /^zebar$/,
        replacement: fileURLToPath(
          new URL('./tests/mocks/zebar.ts', import.meta.url)
        ),
      },
    ],
  },
};

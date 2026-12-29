import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^(?:\.\.\/)+shared\/dist\/index\.js$/,
        replacement: path.resolve(__dirname, 'shared/src/index.ts'),
      },
      { find: '@shared', replacement: path.resolve(__dirname, 'shared/src') },
      { find: '@', replacement: path.resolve(__dirname, 'web/src') },
    ],
  },
  test: {
    root: '.',
    include: [
      'server/src/**/*.spec.ts',
      'server/src/**/*.test.ts',
      'shared/src/**/*.test.ts',
      'web/src/**/*.test.ts',
      'terminal-ui/src/**/*.test.ts',
      'scripts/**/*.test.mjs',
    ],
    globals: true,
    environment: 'node',
    passWithNoTests: true,
  },
});

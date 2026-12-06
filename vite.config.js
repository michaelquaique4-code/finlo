import { defineConfig } from 'vite';

// Pin the test timezone so date grouping ("Today", "Yesterday") is deterministic.
// Ghana is UTC+0 all year, so this matches the market the app is built for.
process.env.TZ = 'Africa/Accra';

export default defineConfig({
  build: { target: 'es2020', sourcemap: true },
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node'
  }
});

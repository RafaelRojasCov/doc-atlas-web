import { defineConfig } from 'vitest/config'

// Kept apart from vite.config.ts on purpose: tests don't need the React/Tailwind/PWA plugins.
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'worker/src/**/*.test.ts'], environment: 'node' },
})

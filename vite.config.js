import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Keep native light-dark(), @layer and @property (morphkit relies on them) instead of
    // Lightning CSS polyfills: the oldest browsers with all of them.
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
  },
})

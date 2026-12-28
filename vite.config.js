import { defineConfig } from 'vite'

// Relative asset paths so the zipped dist/ runs from any Bloxity host path.
// es2022 for top-level await in main.js (Rapier's wasm init).
// hmr off: the game holds a WebGL scene and module-level state; a reload is the only clean update.
export default defineConfig({
  base: './',
  server: { hmr: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 }, // rapier3d-compat inlines its wasm
  worker: { format: 'es' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
})

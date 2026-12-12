import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // The compatibility package embeds Rapier's WebAssembly in its JS module.
    rollupOptions: { output: { manualChunks: { rapier: ['@dimforge/rapier2d-compat'] } } },
    chunkSizeWarningLimit: 3000,
  },
})

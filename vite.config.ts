import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { builtinModules } from 'node:module';

// Logseq plugins with `"main": true` in package.json run inside an Electron
// renderer with nodeIntegration enabled, so `require('node:*')` works at
// runtime. We emit CommonJS so Rollup generates native `require()` calls
// for externalized Node built-ins — no polyfills or shims needed.
const nodeBuiltins = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

export default defineConfig({
  build: {
    target: 'esnext',
    minify: 'esbuild',
    sourcemap: true,
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'LogseqQmd',
      formats: ['cjs'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      external: (id) => nodeBuiltins.has(id) || id === '@logseq/libs',
      output: {
        globals: { '@logseq/libs': 'logseq' },
        assetFileNames: '[name].[ext]',
      },
    },
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
  },
});

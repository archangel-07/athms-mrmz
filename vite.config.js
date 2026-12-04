import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: '/athms-mrmz/',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        props: resolve(__dirname, 'props.html'),
      },
    },
  },
  server: { host: true },
});

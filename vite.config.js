import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, renameSync } from 'fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

export default defineConfig(({ mode }) => ({
  plugins: [
    viteSingleFile(),
    mode !== 'app' && {
      name: 'rename-single-file-output',
      closeBundle() {
        renameSync('dist/index.html', `dist/invoice-generator-v${pkg.version}.html`);
      },
    },
  ],
  build: {
    outDir: mode === 'app' ? 'dist-app' : 'dist',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
}));

import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';
import path from 'path';

export default defineConfig({
  root: 'src',
  base: '/themes/halo-theme-boommanpro/assets/dist/',
  build: {
    outDir: fileURLToPath(new URL('./templates/assets/dist/', import.meta.url)),
    emptyOutDir: true,
    minify: true,
    cssMinify: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'src/main.js'),
      output: {
        entryFileNames: '[name].js',
        assetFileNames: '[name][extname]',
        // 代码高亮库在文章页按需动态引入，单独成块；其余页面不再下载
        chunkFileNames: '[name].[hash].js'
      }
    },
    sourcemap: false
  }
});

import { defineConfig } from '@rspress/core';
import config from './rspress.config';

export default defineConfig({
  ...config,
  base: '/docs/',
  outDir: 'dist-auto',
  route: { cleanUrls: true, exclude: ['en/guide/basic/quick-start.mdx'] },
});

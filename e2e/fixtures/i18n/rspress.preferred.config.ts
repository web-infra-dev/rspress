import { defineConfig } from '@rspress/core';
import config from './rspress.config';

export default defineConfig({
  ...config,
  base: '/docs/',
  route: { cleanUrls: true, localeRedirect: 'preferred' },
});

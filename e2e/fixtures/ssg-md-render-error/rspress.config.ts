import * as path from 'node:path';
import { defineConfig } from '@rspress/core';

export default defineConfig({
  root: path.join(import.meta.dirname, 'doc'),
  // Keep HTML on CSR so that only SSG-MD renders the page.
  ssg: false,
  llms: true,
});

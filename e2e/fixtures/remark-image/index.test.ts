import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@e2e/test';
import { remarkImage } from '@rspress/core';
import picocolors from 'picocolors';
import { remark } from 'remark';
import remarkStringify from 'remark-stringify';
import { lintRule } from 'unified-lint-rule';

import config from './rspress.config';

type MarkdownRoot = ReturnType<typeof remark.parse>;

const checkDeadImages = lintRule<MarkdownRoot>(
  'check-dead-images',
  (tree, file) => {
    remarkImage({
      docDirectory: config.root,
      remarkImageOptions: config.markdown.image,
      lint: true,
    })(tree, file);
  },
);

test('shares remote image probes across pages and writes dimensions to HTML', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j1ioAAAAASUVORK5CYII=',
    'base64',
  );
  let requests = 0;
  let imageAvailable = false;
  const server = createServer((_request, response) => {
    requests += 1;
    if (!imageAvailable) {
      response.writeHead(503).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'image/png' });
    response.write(png.subarray(0, 24));
    const timer = setTimeout(() => response.end(png.subarray(24)), 30_000);
    response.on('close', () => clearTimeout(timer));
  });
  const appDir = await fs.mkdtemp(
    path.join(import.meta.dirname, '.image-size-'),
  );

  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Expected a TCP address');
    }
    const origin = `http://127.0.0.1:${address.port}`;
    const configPath = path.join(appDir, 'rspress.config.mjs');
    const outDir = path.join(appDir, 'doc_build');
    await fs.mkdir(path.join(appDir, 'docs/public'), { recursive: true });
    await Promise.all([
      fs.writeFile(
        configPath,
        `export default ${JSON.stringify({
          root: path.join(appDir, 'docs'),
          outDir: path.relative(import.meta.dirname, outDir),
          markdown: {
            image: { addDimensions: { remote: { origins: [origin] } } },
          },
          route: { cleanUrls: true },
        })}`,
      ),
      fs.writeFile(path.join(appDir, 'docs/public/local.png'), png),
      fs.writeFile(
        path.join(appDir, 'docs/index.md'),
        `# Home\n\n![Public](/local.png)\n\n![Remote](${origin}/image.png)`,
      ),
      fs.writeFile(
        path.join(appDir, 'docs/other.mdx'),
        `# Other\n\n<img src="${origin}/image.png" alt="Remote" />`,
      ),
    ]);

    const cli = path.resolve(
      import.meta.dirname,
      '../../../packages/core/bin/rspress.js',
    );
    const build = () =>
      promisify(execFile)(
        process.execPath,
        [cli, 'build', '--config', configPath],
        {
          cwd: import.meta.dirname,
          env: { ...process.env, RSPRESS_PERSISTENT_CACHE: 'true' },
        },
      );
    const failed = await build();
    expect(failed.stderr + failed.stdout).toContain('HTTP 503');
    expect(requests).toBe(1);
    expect(
      await fs.readFile(path.join(outDir, 'other.html'), 'utf8'),
    ).not.toMatch(/<img [^>]*width="1" height="1"[^>]*>/);

    requests = 0;
    imageAvailable = true;
    await build();

    for (const [file, imageCount] of [
      ['index.html', 2],
      ['other.html', 1],
    ] as const) {
      const html = await fs.readFile(path.join(outDir, file), 'utf8');
      expect(html.match(/<img [^>]*width="1" height="1"[^>]*>/g)).toHaveLength(
        imageCount,
      );
    }
    expect(requests).toBe(1);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await fs.rm(appDir, { recursive: true, force: true });
  }
});

test.describe('check dead images', async () => {
  test('should not throw on unknown MDX nodes and report dead images via remark message', async () => {
    const filepath = path.resolve(import.meta.dirname, 'doc/index.md');
    // remark without remark-mdx: would throw "Cannot handle unknown node `mdxjsEsm`"
    // if remarkImage transforms nodes even in lint mode
    const { messages } = await remark()
      .use(checkDeadImages)
      .use(remarkStringify)
      .process({ path: filepath, value: await fs.readFile(filepath) });
    expect(messages).toHaveLength(1);
    expect(messages[0].reason).toBe(
      `Dead images found:\n  ${picocolors.green(`"![..](./not-exist.png)"`)} ${picocolors.gray(path.resolve(import.meta.dirname, 'doc/not-exist.png'))}`,
    );
  });
});

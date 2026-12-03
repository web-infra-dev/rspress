import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@e2e/test';
import {
  getPort,
  killProcess,
  runBuildCommand,
  runPreviewCommand,
} from '../../utils/runCommands';

for (const { placement, config, viewText, menuTexts } of [
  {
    placement: 'title',
    config: 'rspress.config.ts',
    viewText: 'View as Markdown',
    menuTexts: [
      'Copy Markdown link',
      'View as Markdown',
      'Open in ChatGPT',
      'Open in Claude',
    ],
  },
  {
    placement: 'outline',
    config: 'rspress-outline.config.ts',
    viewText: '以 Markdown 查看',
    menuTexts: [
      '复制 Markdown 链接',
      '以 Markdown 查看',
      '在 ChatGPT 中打开',
      '在 Claude 中打开',
    ],
  },
]) {
  test(`view as Markdown should open the current page from ${placement}`, async ({
    page,
  }) => {
    const appDir = import.meta.dirname;
    await runBuildCommand(appDir, config);
    const port = await getPort();
    const app = await runPreviewCommand(appDir, port, ['-c', config]);
    const origin = `http://localhost:${port}`;
    const trigger = page.locator(
      placement === 'title'
        ? '.rp-llms-view-options__trigger'
        : '.rp-outline__open-in-wrapper > button',
    );

    try {
      await page.goto(`${origin}/docs/?from=test#code-blocks`);
      await trigger.click();
      await expect(page.locator('.rp-llms-view-options__menu-item')).toHaveText(
        menuTexts,
      );
      const link = page.getByRole('link', { name: viewText, exact: true });
      await expect(link).toHaveAttribute('href', '/docs/index.md');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

      const popupPromise = page.waitForEvent('popup');
      await link.click();
      const popup = await popupPromise;
      try {
        await expect(popup).toHaveURL(`${origin}/docs/index.md`);
        await expect(popup.locator('body')).toContainText('Rspress uses');
      } finally {
        await popup.close();
      }

      await page
        .locator('.rspress-doc')
        .getByRole('link', { name: 'MDX and React components', exact: true })
        .click();
      await expect(page).toHaveURL(`${origin}/docs/components`);
      await trigger.click();
      await expect(
        page.getByRole('link', { name: viewText, exact: true }),
      ).toHaveAttribute('href', '/docs/components.md');
    } finally {
      await killProcess(app);
    }
  });
}

test('llms should be enabled by default', async () => {
  const appDir = import.meta.dirname;
  await runBuildCommand(appDir);

  const docBuildDir = path.join(appDir, 'doc_build');
  const files = [
    'llms.txt',
    'index.md',
    'components.md',
    'tsx-page.md',
    'llms-full.txt',
  ];

  for (const file of files) {
    const filePath = path.join(docBuildDir, file);
    const stat = await fs.stat(filePath);
    if (!stat.isFile() || stat.size <= 0) {
      throw new Error(`Expected non-empty file: ${filePath}`);
    }
  }

  const componentsMd = await fs.readFile(
    path.join(docBuildDir, 'components.md'),
    'utf-8',
  );
  expect(componentsMd).toContain('**docs/index.mdx**');
  expect(componentsMd).toContain('**docs/_mdx-fragment.mdx**');
  expect(componentsMd).toContain('**docs/_tsx-component.tsx**');
  expect(componentsMd).toContain('This is **mdx fragment**.');
  expect(componentsMd).toContain('This is a component from tsx');

  const llmsFullTxt = await fs.readFile(
    path.join(docBuildDir, 'llms-full.txt'),
    'utf-8',
  );
  expect(llmsFullTxt).toContain('url: https://example.com/docs/index.md');

  const llmsTxt = await fs.readFile(
    path.join(docBuildDir, 'llms.txt'),
    'utf-8',
  );
  expect(llmsTxt).toContain('# Rspress SSG MDX Test');
  expect(llmsTxt).toContain('## Others');
  expect(llmsTxt).toContain(
    '- [MDX and React components](https://example.com/docs/components.md)',
  );
  expect(llmsTxt).toContain(
    '- [tsx-page](https://example.com/docs/tsx-page.md)',
  );

  const indexMd = await fs.readFile(
    path.join(docBuildDir, 'index.md'),
    'utf-8',
  );
  expect(
    indexMd
      .trimStart()
      .startsWith(
        '> For AI agents: the complete documentation index is available at https://example.com/docs/llms.txt, the full documentation bundle is available at https://example.com/docs/llms-full.txt.',
      ),
  ).toBeTruthy();
  expect(indexMd).toContain(
    '[MDX and React components](https://example.com/docs/components.md)',
  );

  const indexHtml = await fs.readFile(
    path.join(docBuildDir, 'index.html'),
    'utf-8',
  );
  const head = indexHtml.split('</head>')[0];
  expect(head.match(/rel="alternate" type="text\/markdown"/g)).toHaveLength(1);
  expect(head).toContain('href="https://example.com/docs/index.md"');
  expect(head.match(/rel="describedby"/g)).toHaveLength(1);
  expect(head).toContain('href="https://example.com/docs/llms.txt"');
  const notFoundHtml = await fs.readFile(
    path.join(docBuildDir, '404.html'),
    'utf-8',
  );
  expect(notFoundHtml).not.toContain('type="text/markdown"');
  expect(notFoundHtml).not.toContain('rel="describedby"');
  const hintHtml = indexHtml.match(
    /<div[^>]*class="rp-llms-hint"[\s\S]*?<\/div>/,
  )?.[0];
  if (!hintHtml) {
    throw new Error('Expected llms directive hint in index.html');
  }
  expect(hintHtml).toMatch(/clip:rect\(0, ?0, ?0, ?0\)/);
  expect(hintHtml).not.toContain('display:none');
  expect(hintHtml).not.toContain('hidden=""');
  expect(hintHtml).not.toContain('aria-hidden="true"');
  expect(hintHtml).not.toContain('<a ');
  expect(hintHtml).toContain(
    'For AI agents: the complete documentation index is available at https://example.com/docs/llms.txt, the full documentation bundle is available at https://example.com/docs/llms-full.txt, and this page is available as Markdown at https://example.com/docs/index.md.',
  );
});

test('nested MDX should export resolved content', async () => {
  const appDir = import.meta.dirname;
  await runBuildCommand(appDir);
  const markdown = await fs.readFile(
    path.join(appDir, 'doc_build', 'structured.md'),
    'utf-8',
  );
  expect(markdown).toContain(
    '2. **Read [release notes](https://example.com/sdk/releases/4.2.0)** for SDK 4.2.0.\n\nNext paragraph.',
  );
  expect(markdown).toContain('left | right');
  expect(markdown).toContain(
    '- [x] [release notes](https://example.com/sdk/releases/4.2.0)',
  );
  expect(markdown).not.toContain('<ReleaseLink');
  expect(markdown).not.toContain('{sdkVersion}');
  expect(markdown).not.toMatch(/rspress[0-9a-f]{32}mdx/);
  const html = await fs.readFile(
    path.join(appDir, 'doc_build', 'structured.html'),
    'utf-8',
  );
  expect(html).toContain('<p>Y<em>X</em> b</p>');
  expect(html).not.toContain('rspress-md-');
});

test('custom llms.txt renderer should be successful', async () => {
  const appDir = import.meta.dirname;
  await runBuildCommand(appDir, 'rspress-custom-llms-txt.config.ts');

  const llmsTxt = await fs.readFile(
    path.join(appDir, 'doc_build', 'llms.txt'),
    'utf-8',
  );
  expect(llmsTxt).toContain('# Custom Rspress SSG MDX Test');
  expect(llmsTxt).toContain('> Rspress SSG MDX Test Description');
  expect(llmsTxt).toContain('- Language: en');
  expect(llmsTxt).toContain('- Version: default');
  expect(llmsTxt).toContain('- Base: /docs/');
  expect(llmsTxt).toContain('- Site origin: https://example.com');
  expect(llmsTxt).toContain('## Docs');
  expect(llmsTxt).toContain(
    '- [MDX and React components](https://example.com/docs/components.md) (/components, en, default)',
  );
  expect(llmsTxt).toContain(
    '- [tsx-page](https://example.com/docs/tsx-page.md) (/tsx-page, en, default)',
  );
});

test('csr should be successful', async () => {
  const appDir = import.meta.dirname;
  await runBuildCommand(appDir, 'rspress-csr.config.ts');

  const files = await fs.readdir(path.join(appDir, 'doc_build'));
  expect(files).not.toContain('llms.txt');
  expect(files).not.toContain('llms-full.txt');
  expect(files).not.toContain('index.md');
});

for (const { ssg, llms, config } of [
  { ssg: true, llms: false, config: 'rspress-ssg-only.config.ts' },
  { ssg: false, llms: true, config: 'rspress-llms-only.config.ts' },
]) {
  test(`ssg: ${ssg}, llms: ${llms} should render independently`, async ({
    page,
  }) => {
    const appDir = import.meta.dirname;
    await runBuildCommand(appDir, config);

    const docBuildDir = path.join(appDir, 'doc_build');
    const html = await fs.readFile(
      path.join(docBuildDir, 'index.html'),
      'utf-8',
    );
    expect(html.includes('<div id="__rspress_root"></div>')).toBe(!ssg);
    expect(html.includes('Rspress uses')).toBe(ssg);
    const head = html.split('</head>')[0];
    expect(head.includes('rel="alternate" type="text/markdown"')).toBe(llms);
    expect(head.includes('rel="describedby"')).toBe(llms);

    const files = await fs.readdir(docBuildDir);
    for (const file of ['index.md', 'llms.txt', 'llms-full.txt']) {
      expect(files.includes(file)).toBe(llms);
    }
    if (llms) {
      const markdown = await fs.readFile(
        path.join(docBuildDir, 'index.md'),
        'utf-8',
      );
      expect(markdown).toContain('Rspress uses');
      expect(markdown.trimStart()).toMatch(/^> For AI agents:/);
    }

    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (/hydrate|hydration|Minified React error/i.test(message.text())) {
        errors.push(message.text());
      }
    });

    const port = await getPort();
    const app = await runPreviewCommand(appDir, port, ['-c', config]);
    try {
      await page.goto(`http://localhost:${port}/docs/`, {
        waitUntil: 'networkidle',
      });
      await expect(
        page.getByRole('heading', { name: 'Code blocks', exact: true }),
      ).toBeVisible();
      await page
        .locator('.rspress-doc')
        .getByRole('link', {
          name: 'MDX and React components',
          exact: true,
        })
        .click();
      await expect(
        page.getByRole('heading', {
          name: 'MDX and React components',
          exact: true,
        }),
      ).toBeVisible();
      const markdownLink = page.locator(
        'head link[rel="alternate"][type="text/markdown"]',
      );
      const indexLink = page.locator('head link[rel="describedby"]');
      if (llms) {
        await expect(markdownLink).toHaveAttribute(
          'href',
          'https://example.com/docs/components.md',
        );
        await expect(indexLink).toHaveAttribute(
          'href',
          'https://example.com/docs/llms.txt',
        );
      } else {
        await expect(markdownLink).toHaveCount(0);
        await expect(indexLink).toHaveCount(0);
      }
      expect(errors).toEqual([]);
    } finally {
      await killProcess(app);
    }
  });
}

test('disabling the llms directive hint keeps the discovery links', async () => {
  const appDir = import.meta.dirname;
  await runBuildCommand(appDir, 'rspress-no-llms-hint.config.ts');

  const indexHtml = await fs.readFile(
    path.join(appDir, 'doc_build', 'index.html'),
    'utf-8',
  );
  expect(indexHtml).not.toContain('For AI agents:');
  const head = indexHtml.split('</head>')[0];
  expect(head).toContain(
    '<link rel="alternate" type="text/markdown" href="https://example.com/docs/index.md"',
  );
  expect(head).toContain(
    '<link rel="describedby" href="https://example.com/docs/llms.txt"',
  );
  const indexMd = await fs.readFile(
    path.join(appDir, 'doc_build', 'index.md'),
    'utf-8',
  );
  expect(indexMd).not.toContain('For AI agents:');
});

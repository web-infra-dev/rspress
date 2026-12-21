import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@e2e/test';
import {
  getPort,
  killProcess,
  runBuildCommand,
  runPreviewCommand,
} from '../../utils/runCommands';

test.describe('Shiki code blocks', async () => {
  let appPort: number;
  let app: unknown;
  test.beforeAll(async () => {
    const appDir = import.meta.dirname;
    appPort = await getPort();
    await runBuildCommand(appDir);
    app = await runPreviewCommand(appDir, appPort);
  });

  test.afterAll(async () => {
    if (app) {
      await killProcess(app);
    }
  });

  test('should render shiki code block successfully', async ({ page }) => {
    await page.goto(`http://localhost:${appPort}`, {
      waitUntil: 'networkidle',
    });
    const shikiDoms = page.locator('.rp-codeblock__content');
    await expect(shikiDoms).toHaveCount(7);

    await expect(shikiDoms.first().locator('.line.diff.remove')).toHaveCount(1);
    await expect(shikiDoms.first().locator('.line.diff.add')).toHaveCount(1);
    await expect(shikiDoms.nth(2).locator('.line.error')).toHaveCount(1);
    await expect(shikiDoms.nth(2).locator('.line.warning')).toHaveCount(1);
    await expect(shikiDoms.nth(3).locator('.line.focused')).toHaveCount(1);
    await expect(shikiDoms.nth(4).locator('.line.highlighted')).toHaveCount(3);

    await expect(shikiDoms.nth(6).locator('.highlighted-word')).toHaveText(
      'highlighted',
    );

    await expect(shikiDoms.nth(6).locator('.highlighted-word')).toHaveCSS(
      'background-color',
      'rgba(59, 130, 246, 0.1)',
    );

    const firstShikiDom = shikiDoms.first();

    expect(
      await firstShikiDom
        .locator('code')
        .evaluate(node =>
          node.computedStyleMap().get('white-space')?.toString(),
        ),
    ).toBe('pre');

    await firstShikiDom.locator('button[title="Toggle code wrap"]').click();
    expect(
      await firstShikiDom
        .locator('code')
        .evaluate(node =>
          node.computedStyleMap().get('white-space')?.toString(),
        ),
    ).toBe('pre-wrap');
  });

  test('langAlias', async ({ page }) => {
    await page.goto(`http://localhost:${appPort}/langAlias`, {
      waitUntil: 'networkidle',
    });
    const shikiDoms = page.locator('.rp-codeblock__content');
    await expect(shikiDoms).toHaveCount(1);
  });

  test('shows full paths with filename-specific tree-shakeable icons', async ({
    page,
  }) => {
    await page.goto(`http://localhost:${appPort}/filename`, {
      waitUntil: 'networkidle',
    });
    const titles = page.locator('.rp-codeblock__title');
    await expect(titles).toHaveText([
      'formatPrice.js',
      'src/index.ts',
      'src/shared utils/index.ts',
      'Cargo.toml',
      'scripts/deploy',
      'config/example.unknown',
      'src/index.ts',
    ]);

    // First 6 code blocks have filename -> render SVG icons (filename match, bash lang fallback, and UI IconCodeFile fallback).
    const iconSvgs = titles.locator('.rp-codeblock__title-icon svg');
    await expect(iconSvgs).toHaveCount(6);
    const svgHtmlList = await iconSvgs.evaluateAll(elements =>
      elements.map(el => el.outerHTML),
    );
    // Repeated TypeScript filenames render identical icons; distinct filetypes differ.
    expect(svgHtmlList[1]).toBe(svgHtmlList[2]);
    expect(new Set(svgHtmlList).size).toBe(5);
    // TOML icon uses currentColor so it adapts to both light and dark modes.
    expect(svgHtmlList[3]).toContain('currentColor');
    // Bash script without an extension falls back to shell icon instead of generic file icon.
    expect(svgHtmlList[4]).not.toBe(svgHtmlList[5]);

    // Plain title without filename renders no icon.
    await expect(
      titles.last().locator('.rp-codeblock__title-icon'),
    ).toHaveCount(0);
    await expect(page.locator('.rp-codeblock__content').nth(2)).toHaveClass(
      /--line-numbers/,
    );

    // Verify tree-shaking: unused built-in code icons are not bundled into web JS output.
    const buildDir = path.join(import.meta.dirname, 'doc_build');
    const jsFiles: string[] = [];
    const walkJs = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkJs(full);
        } else if (entry.name.endsWith('.js')) {
          jsFiles.push(full);
        }
      }
    };
    walkJs(path.join(buildDir, 'static', 'js'));
    const allJs = jsFiles.map(f => readFileSync(f, 'utf-8')).join('\n');

    // Distinctive colors/paths from unused icons (vue, svelte, docker, graphql) must be tree-shaken out.
    const unusedIconSnippets = [
      '#41b883', // vue.svg
      '#ff5722', // svelte.svg
      '#7c4dff', // astro.svg
      '#ec407a', // sass.svg / graphql.svg
    ];
    for (const snippet of unusedIconSnippets) {
      expect(allJs).not.toContain(snippet);
    }

    const filenameHtml = readFileSync(
      path.join(buildDir, 'filename.html'),
      'utf-8',
    );
    expect(filenameHtml).not.toContain('data:image/svg+xml');
  });

  test('centers the file icon on the filename cap height', async ({ page }) => {
    await page.goto(`http://localhost:${appPort}/filename`);
    const titles = page.locator('.rp-codeblock__title');
    const filenameHeader = titles.nth(1);
    const filename = filenameHeader.getByText('src/index.ts', { exact: true });
    const centerOffset = await filename.evaluate(label => {
      const cap = document.createElement('span');
      cap.style.cssText =
        'display: inline-block; width: 0; height: 1cap; vertical-align: baseline';
      label.append(cap);

      const capBox = cap.getBoundingClientRect();
      const iconBox = label.previousElementSibling!.getBoundingClientRect();
      cap.remove();
      return (
        iconBox.top + iconBox.height / 2 - (capBox.top + capBox.height / 2)
      );
    });

    expect(Math.abs(centerOffset)).toBeLessThan(0.5);
    const plainHeader = titles.last();
    expect(await filenameHeader.boundingBox()).toMatchObject({
      height: expect.closeTo((await plainHeader.boundingBox())!.height, 0),
    });
  });

  test('should keep line backgrounds full width without selection gaps', async ({
    page,
  }) => {
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`http://localhost:${appPort}`, {
        waitUntil: 'networkidle',
      });

      const lines = await page.locator('.shiki .line').evaluateAll(nodes =>
        nodes.map(node => {
          const range = document.createRange();
          range.selectNodeContents(node);
          const rect = node.getBoundingClientRect();
          const pre = node.closest('pre')!.getBoundingClientRect();
          return {
            decorated: node.matches('.diff, .highlighted'),
            left: rect.left,
            right: rect.right,
            width: rect.width,
            textWidth: range.getBoundingClientRect().width,
            preLeft: pre.left,
            preRight: pre.right,
          };
        }),
      );

      for (const line of lines) {
        if (line.decorated) {
          expect(line.left).toBeCloseTo(line.preLeft, 1);
          expect(line.right).toBeCloseTo(line.preRight, 1);
        } else {
          expect(line.width).toBeCloseTo(line.textWidth, 1);
        }
      }
    }
  });

  test('should support lineNumbers and wrapCode meta attributes', async ({
    page,
  }) => {
    await page.goto(`http://localhost:${appPort}/metaAttributes`, {
      waitUntil: 'networkidle',
    });

    // First code block has lineNumbers meta - check if lineNumbers property is set
    const codeBlockWithLineNumbers = page
      .locator('.rp-codeblock__content')
      .first();
    await expect(codeBlockWithLineNumbers).toHaveClass(
      /rp-codeblock__content--line-numbers/,
    );
    await expect(codeBlockWithLineNumbers).not.toHaveClass(
      /rp-codeblock__content--wrap-code/,
    );

    // Second code block has no meta - check if no extra class is applied
    const codeBlockWithoutBoth = page.locator('.rp-codeblock__content').nth(1);
    await expect(codeBlockWithoutBoth).not.toHaveClass(
      /rp-codeblock__content--line-numbers/,
    );
    await expect(codeBlockWithoutBoth).not.toHaveClass(
      /rp-codeblock__content--wrap-code/,
    );

    // Third code block has wrapCode meta - check if wrapCode property is set and wrapping is applied
    const codeBlockWithWrap = page.locator('.rp-codeblock__content').nth(2);
    await expect(codeBlockWithWrap).not.toHaveClass(
      /rp-codeblock__content--line-numbers/,
    );
    await expect(codeBlockWithWrap).toHaveClass(
      /rp-codeblock__content--wrap-code/,
    );

    // Fifth code block has both attributes
    const codeBlockWithBoth = page.locator('.rp-codeblock__content').nth(4);
    await expect(codeBlockWithBoth).toHaveClass(
      /rp-codeblock__content--line-numbers/,
    );
    await expect(codeBlockWithBoth).toHaveClass(
      /rp-codeblock__content--wrap-code/,
    );
  });
});

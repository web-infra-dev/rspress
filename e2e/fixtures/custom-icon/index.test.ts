import { expect, test } from '@e2e/test';
import { getPort, killProcess, runDevCommand } from '../../utils/runCommands';

test.describe('custom icon', async () => {
  let appPort: number;
  let app: Awaited<ReturnType<typeof runDevCommand>>;
  test.beforeAll(async () => {
    const appDir = import.meta.dirname;
    appPort = await getPort();
    app = await runDevCommand(appDir, appPort);
  });

  test.afterAll(async () => {
    if (app) {
      await killProcess(app);
    }
  });

  test('Index page', async ({ page }) => {
    await page.goto(`http://localhost:${appPort}`, {
      waitUntil: 'networkidle',
    });
    await expect(page.locator('h1')).toContainText('Hello world');

    const searchIcon = page.locator('.rp-search-button__content img').first();
    await expect(searchIcon).toHaveAttribute(
      'src',
      /data:image\/svg\+xml;base64/,
    );

    const titles = page.locator('.rp-codeblock__title');
    await expect(titles).toHaveText([
      'src/index.ts',
      'src/main.zig',
      'foo.unknown',
    ]);
    // Both overridden IconCodeTypeScript and custom codeBlockIcons['.zig'] use IconSearch (img data url).
    await expect(
      titles.nth(0).locator('.rp-codeblock__title-icon img'),
    ).toHaveAttribute('src', /data:image\/svg\+xml;base64/);
    await expect(
      titles.nth(1).locator('.rp-codeblock__title-icon img'),
    ).toHaveAttribute('src', /data:image\/svg\+xml;base64/);
    // Unmatched filename falls back to built-in IconCodeFile (inline SVG).
    await expect(
      titles.nth(2).locator('.rp-codeblock__title-icon svg'),
    ).toHaveCount(1);
  });
});

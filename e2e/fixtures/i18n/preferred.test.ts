import { expect, test } from '@e2e/test';
import { getPort, killProcess, runDevCommand } from '../../utils/runCommands';

let app: Awaited<ReturnType<typeof runDevCommand>>;
let base: string;

test.beforeAll(async () => {
  const port = await getPort();
  app = await runDevCommand(
    import.meta.dirname,
    port,
    'rspress.preferred.config.ts',
  );
  base = `http://localhost:${port}/docs/`;
});

test.afterAll(async () => {
  if (app) await killProcess(app);
});

test('follows the browser on repeat visits and remembers an explicit switch', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  for (let visit = 0; visit < 2; visit++) {
    await page.goto(base + '?q=1#intro');
    await expect(page).toHaveURL(base + 'en/?q=1#intro');
  }
  await page
    .locator('.rp-nav__others .rp-nav-menu__item__container', {
      hasText: 'English',
    })
    .hover();
  await page.locator('.rp-hover-group__item a[hreflang="zh"]').click();
  await expect(page.locator('h1').first()).toContainText('首页');
  await page.goto(base + 'en/guide/basic/install?q=2#top');
  await expect(page).toHaveURL(base + 'guide/basic/install?q=2#top');
  await page.reload();
  await expect(page).toHaveURL(base + 'guide/basic/install?q=2#top');
});

test('remembers a mobile menu choice over the browser default', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'zh-CN' }),
  );
  await page.goto(base + 'en/');
  await expect(page).toHaveURL(/\/docs\/?$/);
  await page.locator('.rp-nav-hamburger:visible').first().click();
  await page.locator('.rp-nav-screen--open .rp-nav-screen-langs').click();
  await page
    .locator(
      '.rp-nav-screen--open a.rp-nav-screen-langs-group__item[hreflang="en"]',
    )
    .click();
  await expect(page).toHaveURL(base + 'en/');
  await page.goto(base);
  await expect(page).toHaveURL(base + 'en/');
});

import { expect, test } from '@e2e/test';
import {
  getPort,
  killProcess,
  runPreviewCommand,
  runBuildCommand,
  runDevCommand,
} from '../../utils/runCommands';

const config = 'rspress.auto.config.ts';
let app: Awaited<ReturnType<typeof runPreviewCommand>>;
let base: string;

test.beforeAll(async () => {
  const port = await getPort();
  await runBuildCommand(import.meta.dirname, config);
  app = await runPreviewCommand(import.meta.dirname, port, ['-c', config]);
  base = `http://localhost:${port}/docs/`;
});

test.afterAll(async () => {
  if (app) await killProcess(app);
});

test('keeps the requested page when a translation is missing', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  const url = `${base}guide/basic/quick-start`;
  await page.goto(url);
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('link', { name: /绝对路径/ })).toBeVisible();
});

test('keeps the requested page when the browser language is unsupported', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'nl-NL' }),
  );
  const url = `${base}en/guide/basic/install`;
  await page.goto(url);
  await expect(page).toHaveURL(url);
});

test('matches the browser on a first visit to a prefixed document in dev, including case-insensitive URLs', async ({
  page,
}) => {
  const port = await getPort();
  const dev = await runDevCommand(import.meta.dirname, port, config);
  try {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'language', { value: 'zh-CN' }),
    );
    const root = `http://localhost:${port}/docs/`;
    await page.goto(`${root}en/guide/basic/install?from=share#intro`);
    await expect(page).toHaveURL(`${root}guide/basic/install?from=share#intro`);
    expect(
      await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
    ).toBeNull();

    await page.goto(`${root}EN/Guide/Basic/Install?from=case#intro`);
    await expect(page).toHaveURL(`${root}guide/basic/install?from=case#intro`);
  } finally {
    if (dev) await killProcess(dev);
  }
});

test('redirects before hydration even when external scripts are blocked', async ({
  page,
}) => {
  await page.route('**/*', route =>
    route.request().resourceType() === 'script'
      ? route.abort()
      : route.continue(),
  );
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  await page.goto(`${base}?from=home#intro`);
  await expect(page).toHaveURL(`${base}en/?from=home#intro`);
  expect(
    await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBeNull();
});

test('saves preferred language only after 30 seconds of visible browsing', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  await page.goto(`${base}?from=home#intro`);
  await expect(page).toHaveURL(`${base}en/?from=home#intro`);
  await expect(
    page.getByRole('heading', { name: 'Index', exact: true }),
  ).toBeVisible();
  const preference = () =>
    page.evaluate(() => localStorage.getItem('rspress-locale:/docs/'));
  expect(await preference()).toBeNull();
  await page.clock.fastForward(10000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(60000);
  expect(await preference()).toBeNull();
  await page.goto(`${base}guide/basic/install?from=share#intro`);
  await expect(page).toHaveURL(
    `${base}en/guide/basic/install?from=share#intro`,
  );
  await expect(
    page.getByRole('heading', { name: 'Install', exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(19000);
  expect(await preference()).toBeNull();
  await page.clock.fastForward(1001);
  expect(await preference()).toBe('en');
});

for (const mobile of [false, true]) {
  test(`immediately uses an explicit ${mobile ? 'mobile' : 'desktop'} language switch for shared links`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: mobile ? 375 : 1440, height: 800 });
    await page.clock.install();
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'language', { value: 'en-US' }),
    );
    await page.goto(base);
    await expect(page).toHaveURL(`${base}en/`);
    if (mobile) {
      await page.locator('.rp-nav-hamburger:visible').click();
      await page.locator('.rp-nav-screen--open .rp-nav-screen-langs').click();
    } else {
      await page
        .locator('.rp-nav__others .rp-nav-menu__item__container', {
          hasText: 'English',
        })
        .hover();
    }
    await page.locator('a[hreflang="zh"]:visible').click();
    await expect(
      page.getByRole('heading', { name: '首页', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
    ).toBe('zh');
    await page.clock.fastForward(31000);
    expect(
      await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
    ).toBe('zh');
    const shared = `${base}en/guide/basic/install`;
    await page.goto(shared);
    await expect(page).toHaveURL(`${base}guide/basic/install`);
    await page.goto(base);
    await expect(
      page.getByRole('heading', { name: '首页', exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(base);
  });
}

test('persists a Cmd/Ctrl-clicked language menu choice so the new tab stays on that language', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  await page.goto(base);
  await expect(page).toHaveURL(`${base}en/`);
  await page.evaluate(() =>
    localStorage.setItem('rspress-locale:/docs/', 'en'),
  );
  await page
    .locator('.rp-nav__others .rp-nav-menu__item__container', {
      hasText: 'English',
    })
    .hover();

  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  const [newPage] = await Promise.all([
    context.waitForEvent('page'),
    page.locator('a[hreflang="zh"]:visible').click({ modifiers: [modifier] }),
  ]);
  await newPage.waitForLoadState('domcontentloaded');
  await expect(newPage).toHaveURL(base);
  await expect(
    newPage.getByRole('heading', { name: '首页', exact: true }),
  ).toBeVisible();
  expect(
    await newPage.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBe('zh');
  await newPage.close();
});

test('tracks dwell time per language across client-side SPA navigation', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  await page.goto(base);
  await expect(page).toHaveURL(`${base}en/`);
  await expect(
    page.getByRole('heading', { name: 'Index', exact: true }),
  ).toBeVisible();

  const preference = () =>
    page.evaluate(() => localStorage.getItem('rspress-locale:/docs/'));

  await page.clock.fastForward(10000);
  expect(await preference()).toBeNull();

  await page.evaluate(() => {
    window.history.pushState({}, '', '/docs/guide/basic/install');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(
    page.getByRole('heading', { name: '安装', exact: true }),
  ).toBeVisible();

  // 10s on English + 25s on Chinese must not save English or prematurely save Chinese.
  await page.clock.fastForward(25000);
  expect(await preference()).toBeNull();

  // After 30s total on Chinese, Chinese is saved.
  await page.clock.fastForward(5000);
  expect(await preference()).toBe('zh');
});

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

test('keeps an untranslated page without saving its language', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'language', { value: 'en-US' }),
  );
  const url = `${base}guide/basic/quick-start`;
  await page.goto(url);
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('link', { name: /绝对路径/ })).toBeVisible();
  await page.clock.fastForward(31000);
  expect(
    await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBeNull();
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

test('matches the browser on repeated visits without saving a preference', async ({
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
  await page.clock.fastForward(31000);
  expect(
    await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBeNull();
  await page.goto(`${base}guide/basic/install?from=share#intro`);
  await expect(page).toHaveURL(
    `${base}en/guide/basic/install?from=share#intro`,
  );
  await expect(
    page.getByRole('heading', { name: 'Install', exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(31000);
  expect(
    await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBeNull();
  await page.goto(base);
  await expect(page).toHaveURL(`${base}en/`);
});

for (const mobile of [false, true]) {
  test(`immediately uses an explicit ${mobile ? 'mobile' : 'desktop'} language switch for shared links`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: mobile ? 375 : 1440, height: 800 });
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

for (const button of ['left', 'middle'] as const) {
  test(`persists a ${button === 'left' ? 'Cmd/Ctrl' : 'middle'}-clicked language menu choice before opening a new tab`, async ({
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
      page.locator('a[hreflang="zh"]:visible').click({
        button,
        modifiers: button === 'left' ? [modifier] : [],
      }),
    ]);
    await newPage.waitForLoadState('domcontentloaded');
    await expect(newPage).toHaveURL(base);
    await expect(
      newPage.getByRole('heading', { name: '首页', exact: true }),
    ).toBeVisible();
    expect(
      await newPage.evaluate(() =>
        localStorage.getItem('rspress-locale:/docs/'),
      ),
    ).toBe('zh');
    await newPage.close();
  });
}

test('does not save a preference after client-side navigation to an untranslated page', async ({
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

  await page.evaluate(() => {
    window.history.pushState({}, '', '/docs/guide/basic/quick-start');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { name: '快速开始' })).toBeVisible();
  await page.clock.fastForward(31000);
  expect(
    await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBeNull();

  await page.getByRole('link', { name: /绝对路径/ }).click();
  await expect(
    page.getByRole('heading', { name: '安装', exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(`${base}guide/basic/install`);
  expect(
    await page.evaluate(() => localStorage.getItem('rspress-locale:/docs/')),
  ).toBeNull();
});

import { expect, test } from '@e2e/test';
import { getPort, killProcess, runDevCommand } from '../../utils/runCommands';

test.describe('callout syntax in Markdown and MDX', async () => {
  let appPort: number;
  let app: Awaited<ReturnType<typeof runDevCommand>> | null;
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

  test('should transform github alert syntax to contain syntax', async ({
    page,
  }) => {
    await page.goto(`http://localhost:${appPort}`, {
      waitUntil: 'networkidle',
    });

    const topLevelCallouts = page.locator('.rspress-doc > .rp-callout');
    await expect(topLevelCallouts).toHaveCount(9);

    const listCallouts = page.locator(
      '.rspress-doc > ol li > .rp-callout, .rspress-doc > ul li > .rp-callout',
    );
    await expect(listCallouts).toHaveCount(2);

    const stepsCallouts = page.locator('.rp-steps .rp-callout');
    await expect(stepsCallouts).toHaveCount(2);

    const multiLineCallout = topLevelCallouts.nth(8);
    const multiLineText = await multiLineCallout.innerText();
    expect(multiLineText).toContain('Multi-line line 1');
    expect(multiLineText).toContain('Multi-line line 2');
    expect(multiLineText).toContain('Multi-line line 3');

    const allCallouts = [topLevelCallouts, listCallouts, stepsCallouts];
    const containerTypes: string[] = [];

    for (const calloutsLocator of allCallouts) {
      const count = await calloutsLocator.count();
      for (let i = 0; i < count; i++) {
        const className = await calloutsLocator.nth(i).getAttribute('class');
        const modifier = className
          ?.split(' ')
          .find(name => name.startsWith('rp-callout--'));
        containerTypes.push(modifier?.replace('rp-callout--', '') || '');
      }
    }

    expect(containerTypes).toEqual([
      'tip',
      'note',
      'warning',
      'caution',
      'important',
      'danger',
      'info',
      'details',
      'note',
      'info',
      'warning',
      'info',
      'warning',
    ]);
  });

  test('keeps inline code and trailing text in a Markdown callout title', async ({
    page,
  }) => {
    await page.goto(`http://localhost:${appPort}/titles`);
    const title = page.locator('.rp-callout__title');
    await expect(title).toHaveText(
      'Deleting Cargo.lock fixes dependency problems',
    );
    await expect(title.locator('code')).toHaveText('Cargo.lock');
    const body = page.locator('.rp-callout__content');
    await expect(body.locator('p')).toHaveCount(1);
    await expect(body.locator('em')).toHaveText('changes');
  });

  test('separates MDX titles from the next line without a blank line', async ({
    page,
  }) => {
    await page.goto(`http://localhost:${appPort}/titles-mdx`);
    const summary = page.locator('summary.rp-callout__title');
    await expect(summary).toHaveText('code and emphasis');
    await expect(summary.locator('code')).toHaveText('code');
    await expect(summary.locator('strong')).toHaveText('emphasis');
    await expect(
      page.locator('.rp-callout--details .rp-callout__content'),
    ).toHaveText('Body with inline code.');
    await expect(
      page.locator('.rp-callout--tip .rp-callout__title'),
    ).toHaveText('Title');
    await expect(
      page.locator('.rp-callout--tip .rp-callout__content code'),
    ).toHaveText('body');
  });
});

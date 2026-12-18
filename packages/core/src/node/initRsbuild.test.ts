import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { RsbuildConfig } from '@rsbuild/core';
import type { UserConfig } from '@rspress/shared';
import { afterEach, beforeEach, expect, it, rs } from '@rstest/core';
import { normalizeConfigResult } from '../config/loadConfigFile';
import { HeadlessStylePlugin } from './headlessStylePlugin';
import { initRsbuild } from './initRsbuild';
import { PluginDriver } from './PluginDriver';
import { RouteService } from './route/RouteService';

let directory: string;

beforeEach(async () => {
  rs.stubEnv('NODE_ENV', 'production');
  directory = await mkdtemp(path.join(tmpdir(), 'rspress-runtime-mode-'));
  await writeFile(path.join(directory, 'index.md'), '# Runtime mode');
});

afterEach(async () => {
  rs.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

async function getConfigs(
  builderConfig?: RsbuildConfig,
  extraUserConfig?: Partial<UserConfig>,
) {
  const driver = await PluginDriver.create(
    { root: directory, builderConfig, ...extraUserConfig },
    true,
  );
  const config = await driver.modifyConfig();
  const routeService = await RouteService.create({
    scanDir: directory,
    config,
    externalPages: [],
  });
  const rsbuild = await initRsbuild(
    directory,
    normalizeConfigResult(config),
    driver,
    routeService,
    true,
  );
  return rsbuild.initConfigs();
}

it('uses the Rspack runtime for client, HTML, and Markdown compilations', async () => {
  const configs = await getConfigs();
  expect(configs.map(config => config.name)).toEqual([
    'web',
    'node',
    'node_md',
  ]);
  expect(configs.map(config => config.experiments?.runtimeMode)).toEqual([
    'rspack',
    'rspack',
    'rspack',
  ]);
});

it('allows a shared runtime override', async () => {
  const configs = await getConfigs({
    tools: { rspack: { experiments: { runtimeMode: 'webpack' } } },
  });
  expect(configs.map(config => config.experiments?.runtimeMode)).toEqual([
    'webpack',
    'webpack',
    'webpack',
  ]);
});

it('allows an environment-specific runtime override', async () => {
  const configs = await getConfigs({
    environments: {
      web: {
        tools: { rspack: { experiments: { runtimeMode: 'webpack' } } },
      },
    },
  });
  expect(configs.map(config => config.experiments?.runtimeMode)).toEqual([
    'webpack',
    'rspack',
    'rspack',
  ]);
});

  expect(
    typeof localeScript === 'object' &&
      localeScript &&
      'children' in localeScript
      ? localeScript.children
      : '',
  ).toContain('"__RSPRESS_LOCALE_PAGE__"');
});

it('switches style preEntry and registers HeadlessStylePlugin when preset is headless', async () => {
  const defaultConfigs = await getConfigs();
  const webDefaultEntries = JSON.stringify(defaultConfigs[0].entry);
  expect(webDefaultEntries).toContain('styles/index.js');
  expect(
    defaultConfigs[0].plugins?.some(
      plugin => plugin instanceof HeadlessStylePlugin,
    ),
  ).toBe(false);

  const headlessConfigs = await getConfigs(undefined, { preset: 'headless' });
  const webHeadlessEntries = JSON.stringify(headlessConfigs[0].entry);
  expect(webHeadlessEntries).toContain('styles/headless.js');
  expect(webHeadlessEntries).not.toContain('styles/index.js');
  expect(
    headlessConfigs.every(config =>
      config.plugins?.some(plugin => plugin instanceof HeadlessStylePlugin),
    ),
  ).toBe(true);
});

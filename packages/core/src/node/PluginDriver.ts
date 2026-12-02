import path from 'node:path';
import type { TransformContext } from '@rsbuild/core';
import {
  addLeadingSlash,
  addTrailingSlash,
  type PageIndexInfo,
  type RouteMeta,
  type RspressPlugin,
  type UserConfig,
} from '@rspress/shared';
import { haveNavSidebarConfig } from './auto-nav-sidebar';
import type { RouteService } from './route/RouteService';
import { createI18nDataLoader } from './runtimeModule/i18n/getI18nData';
import { createError } from './utils';

type RspressPluginHookKeys =
  | 'beforeBuild'
  | 'config'
  | 'afterBuild'
  | 'addPages'
  | 'addRuntimeModules'
  | 'routeGenerated'
  | 'routeServiceGenerated'
  | 'extendPageData'
  | 'modifySearchIndexData'
  | 'i18nSource';

export class PluginDriver {
  #config: UserConfig;

  #plugins: RspressPlugin[];

  #isProd: boolean;

  #i18nData: ReturnType<typeof createI18nDataLoader>;

  haveNavSidebarConfig = false;

  static create(config: UserConfig, isProd: boolean): Promise<PluginDriver>;
  // TODO: Remove this overload when the legacy (config, configFilePath, isProd) argument format no longer needs compatibility.
  static create(
    config: UserConfig,
    configFilePath: string,
    isProd: boolean,
  ): Promise<PluginDriver>;
  static async create(
    config: UserConfig,
    configFilePathOrIsProd: string | boolean,
    isProd = false,
  ): Promise<PluginDriver> {
    if (typeof configFilePathOrIsProd === 'boolean') {
      isProd = configFilePathOrIsProd;
    }

    const pluginDriver = new PluginDriver(config, isProd);
    await pluginDriver.init();
    return pluginDriver;
  }

  private constructor(config: UserConfig, isProd: boolean) {
    this.#config = config;
    this.#isProd = isProd;
    this.#plugins = [];
    this.#i18nData = createI18nDataLoader(() => this.#config, this);
  }

  // The init function is used to initialize the doc plugins and will execute before the build process.
  async init() {
    // Clear RspressPlugins first, for the watch mode
    this.clearPlugins();
    const config = this.#config;
    const themeConfig = config?.themeConfig || {};
    const lastUpdatedConfig = themeConfig?.lastUpdated;
    const mediumZoomConfig = config?.mediumZoom ?? true;
    if (lastUpdatedConfig) {
      const { pluginLastUpdated } = await import('./last-updated/index');
      this.addPlugin(
        pluginLastUpdated(
          typeof lastUpdatedConfig === 'object'
            ? lastUpdatedConfig.author
            : false,
        ),
      );
    }
    if (mediumZoomConfig) {
      const { pluginMediumZoom } = await import('./medium-zoom/index');
      this.addPlugin(
        pluginMediumZoom(
          typeof mediumZoomConfig === 'object' ? mediumZoomConfig : undefined,
        ),
      );
    }

    (config.plugins || []).forEach(plugin => {
      this.addPlugin(plugin);
    });
  }

  addPlugin(plugin: RspressPlugin) {
    const existedIndex = this.#plugins.findIndex(
      item => item.name === plugin.name,
    );
    // Avoid the duplicated plugin
    if (existedIndex !== -1) {
      throw createError(`The plugin "${plugin.name}" has been registered`);
    }

    this.#plugins.push(plugin);
  }

  get isProd(): boolean {
    return this.#isProd;
  }

  getPlugins() {
    return this.#plugins;
  }

  clearPlugins() {
    this.#plugins = [];
  }

  removePlugin(pluginName: string) {
    const index = this.#plugins.findIndex(item => item.name === pluginName);
    if (index !== -1) {
      this.#plugins.splice(index, 1);
    }
  }

  private async normalizeConfig() {
    this.#config.root ??= 'docs';
    this.#config.ssg ??= true;
    this.#config.llms ??= true;
    this.#config.webMcp ??= true;
    this.#config.sitemap ??= true;
    this.#config.route ??= {};
    this.#config.route.cleanUrls ??= true;
    this.#config.base = addTrailingSlash(
      addLeadingSlash(this.#config.base ?? '/'),
    );
    this.#config.lang ??= 'en';
    this.#config.themeDir ??= path.join(process.cwd(), 'theme');
  }

  async modifyConfig() {
    this.invalidateI18nData();
    this.normalizeConfig();

    let config = this.#config;

    for (let i = 0; i < this.#plugins.length; i++) {
      const plugin = this.#plugins[i];
      if (typeof plugin.config === 'function') {
        config = await plugin.config(
          config || {},
          {
            addPlugin: this.addPlugin.bind(this),
            getI18nData: this.getI18nData.bind(this),
            removePlugin: (pluginName: string) => {
              const index = this.#plugins.findIndex(
                item => item.name === pluginName,
              );
              this.removePlugin(pluginName);
              if (index <= i && index > 0) {
                i--;
              }
            },
          },
          this.#isProd,
        );
      }
    }
    this.#config = config;
    this.haveNavSidebarConfig = haveNavSidebarConfig(config);
    return this.#config;
  }

  getI18nData(
    context?: Pick<TransformContext, 'addDependency' | 'addMissingDependency'>,
  ) {
    return this.#i18nData.get(context);
  }

  invalidateI18nData() {
    this.#i18nData.invalidate();
  }

  async beforeBuild() {
    return this._runParallelAsyncHook(
      'beforeBuild',
      this.#config || {},
      this.#isProd,
    );
  }

  async afterBuild() {
    return this._runParallelAsyncHook(
      'afterBuild',
      this.#config || {},
      this.#isProd,
    );
  }

  async modifySearchIndexData(pages: PageIndexInfo[]) {
    return this._runParallelAsyncHook(
      'modifySearchIndexData',
      pages,
      this.#isProd,
    );
  }

  async extendPageData(pageData: PageIndexInfo) {
    return this._runParallelAsyncHook('extendPageData', pageData, this.#isProd);
  }

  async addPages() {
    const result = await this._runParallelAsyncHook(
      'addPages',
      this.#config || {},
      this.#isProd,
    );
    return result.flat();
  }

  async routeGenerated(routes: RouteMeta[]) {
    return this._runParallelAsyncHook('routeGenerated', routes, this.#isProd);
  }

  async routeServiceGenerated(routeService: RouteService) {
    return this._runParallelAsyncHook(
      'routeServiceGenerated',
      routeService,
      this.#isProd,
    );
  }

  async addRuntimeModules() {
    const result = await this._runParallelAsyncHook(
      'addRuntimeModules',
      this.#config || {},
      this.#isProd,
    );

    return result.reduce((prev, current) => {
      return {
        ...prev,
        ...current,
      };
    }, {});
  }

  async i18nSource(defaultSource: Record<string, Record<string, string>>) {
    let i18nSource = defaultSource;
    for (const plugin of this.#plugins) {
      if (typeof plugin.i18nSource === 'function') {
        i18nSource = (await plugin.i18nSource(i18nSource)) || i18nSource;
      }
    }
    return i18nSource;
  }

  globalUIComponents() {
    const result = this.#plugins.map(plugin => plugin.globalUIComponents || []);
    return result.flat();
  }

  globalStyles(): string[] {
    return this.#plugins
      .filter(plugin => typeof plugin.globalStyles === 'string')
      .map(plugin => plugin.globalStyles) as string[];
  }

  _runParallelAsyncHook<H extends RspressPluginHookKeys>(
    hookName: H,
    ...args: Parameters<Required<RspressPlugin>[H]>
  ): Promise<Awaited<ReturnType<Required<RspressPlugin>[H]>>[]> {
    // @ts-expect-error - FIXME: TS is not able to infer the correct type
    return Promise.all(
      this.#plugins
        .filter(plugin => typeof plugin[hookName] === 'function')
        .map(plugin =>
          plugin[hookName]!(
            // @ts-expect-error - FIXME: TS is not able to infer the correct type
            ...args,
          ),
        ),
    );
  }

  _runSerialAsyncHook<H extends RspressPluginHookKeys>(
    hookName: H,
    ...args: Parameters<Required<RspressPlugin>[H]>
  ) {
    // @ts-expect-error - FIXME: TS is not able to infer the correct type
    return this.#plugins.reduce(async (prev, plugin) => {
      if (typeof plugin[hookName] === 'function') {
        await prev;
        return plugin[hookName](
          // @ts-expect-error - FIXME: TS is not able to infer the correct type
          ...args,
        );
      }
      return prev;
    }, Promise.resolve());
  }
}

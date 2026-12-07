import { createRequire } from 'node:module';
import path from 'node:path';
import { cwd } from 'node:process';
import { fileURLToPath } from 'node:url';
import type {
  LoadConfigResult,
  RestartFn,
  RsbuildConfig,
  RsbuildInstance,
  RsbuildPlugin,
} from '@rsbuild/core';
import { PLUGIN_REACT_NAME, pluginReact } from '@rsbuild/plugin-react';
import { version as rspressVersion } from '@rspress/core/package.json';
import {
  addTrailingSlash,
  MDX_OR_MD_REGEXP,
  normalizeDarkMode,
  removeTrailingSlash,
  type UserConfig,
} from '@rspress/shared';
import { pluginVirtualModule } from 'rsbuild-plugin-virtual-module';
import {
  CSR_CLIENT_ENTRY,
  DEFAULT_THEME,
  DEFAULT_TITLE,
  getInlineLocaleRedirectScript,
  getInlineThemeScript,
  isProduction,
  NODE_SSG_BUNDLE_FOLDER,
  NODE_SSG_BUNDLE_NAME,
  NODE_SSG_MD_BUNDLE_FOLDER,
  NODE_SSG_MD_BUNDLE_NAME,
  OUTPUT_DIR,
  PACKAGE_ROOT,
  PUBLIC_DIR,
  SSG_MD_SERVER_ENTRY,
  SSR_CLIENT_ENTRY,
  SSR_SERVER_ENTRY,
  TEMPLATE_PATH,
} from './constants';
import {
  hintBuilderPluginsBreakingChange,
  hintThemeBreakingChange,
} from './logger/hint';
import { isLlmsHintEnabled, isLlmsUIEnabled } from './llms';
import { createImageSizeLoader } from './mdx/remarkPlugins/image';
import type { PluginDriver } from './PluginDriver';
import type { RouteService } from './route/RouteService';
import { RouteChunkAssetsPlugin } from './route/routeChunkAssets';
import { globalStylesVMPlugin } from './runtimeModule/globalStyles';
import { globalUIComponentsVMPlugin } from './runtimeModule/globalUIComponents';
import { rsbuildPluginI18n } from './runtimeModule/i18n/rsbuildPlugin';
import { rsbuildPluginDocVM } from './runtimeModule/pageData/rsbuildPlugin';
import { routeListVMPlugin } from './runtimeModule/routeList';
import { searchHookVMPlugin } from './runtimeModule/searchHooks';
import { siteDataVMPlugin } from './runtimeModule/siteData/rsbuildPlugin';
import { socialLinksVMPlugin } from './runtimeModule/socialLinks';
import type { FactoryContext } from './runtimeModule/types';
import { rsbuildPluginSitemap } from './sitemap';
import { rsbuildPluginCSR } from './ssg/rsbuildPluginCSR';
import { rsbuildPluginSSG } from './ssg/rsbuildPluginSSG';
import { rsbuildPluginSSGMD } from './ssg-md/rsbuildPluginSSGMD';
import { withFileSizeSummary } from './utils/fileSize';
import {
  createError,
  resolveReactAlias,
  resolveReactRenderToMarkdownAlias,
  resolveReactRouterDomAlias,
} from './utils';

function isPluginIncluded(config: UserConfig, pluginName: string): boolean {
  return Boolean(
    config.builderConfig?.plugins?.some(
      plugin => plugin && (plugin as RsbuildPlugin).name === pluginName,
    ),
  );
}

const require = createRequire(import.meta.url);
const RAW_QUERY_REGEXP = /[?&]raw(?:&|=|$)/;
const NODE_RSPACK_OPTIMIZATION = {
  concatenateModules: false,
  // Keep readable ids to make SSG error stacks easy to understand.
  moduleIds: 'named',
  chunkIds: 'named',
  minimize: false,
} as const;

async function getVirtualModulesFromPlugins(
  pluginDriver: PluginDriver,
): Promise<Record<string, () => string>> {
  const runtimeModule: Record<string, () => string> = {};
  const modulesByPlugin = await pluginDriver.addRuntimeModules();
  Object.keys(modulesByPlugin).forEach(key => {
    if (runtimeModule[key]) {
      throw createError(
        `The runtime module ${key} is duplicated, please check your plugin`,
      );
    }
    runtimeModule[key] = () => modulesByPlugin[key];
  });
  return runtimeModule;
}

async function createInternalBuildConfig(
  userDocRoot: string,
  config: UserConfig,
  enableSSG: boolean,
  routeService: RouteService,
  pluginDriver: PluginDriver,
  restart?: RestartFn,
): Promise<RsbuildConfig> {
  const CUSTOM_THEME_DIR = path.isAbsolute(config.themeDir!)
    ? config.themeDir!
    : path.join(cwd(), config.themeDir!);
  const outDir = config?.outDir ?? OUTPUT_DIR;

  const base = config?.base ?? '/';
  const enableLlmsUI = isLlmsUIEnabled(config);
  const enableLlmsHint = isLlmsHintEnabled(config, enableSSG);
  const localeRedirectScript = getInlineLocaleRedirectScript(
    config,
    pluginDriver.isProd ? undefined : routeService.getRoutes(),
  );

  // In production, we need to add assetPrefix in asset path
  const assetPrefix = isProduction()
    ? addTrailingSlash(config?.builderConfig?.output?.assetPrefix ?? base)
    : '/';
  const routeChunkAssets = new RouteChunkAssetsPlugin(routeService);
  const imageSizeLoader = createImageSizeLoader(
    config.markdown?.image?.addDimensions,
  );

  const normalizeIcon = (icon: string | URL | undefined) => {
    if (!icon) {
      return undefined;
    }

    icon = icon.toString();

    if (icon.startsWith('file://')) {
      icon = fileURLToPath(icon);
    } else if (path.isAbsolute(icon)) {
      return path.join(userDocRoot, PUBLIC_DIR, icon);
    }

    return icon;
  };

  await hintThemeBreakingChange(CUSTOM_THEME_DIR);

  const [
    reactCSRAlias,
    reactSSRAlias,
    reactRouterDomAlias,
    reactRenderToMarkdownAlias,
  ] = await Promise.all([
    resolveReactAlias(false),
    enableSSG ? resolveReactAlias(true) : Promise.resolve({}),
    resolveReactRouterDomAlias(),
    enableSSG && config.llms
      ? resolveReactRenderToMarkdownAlias()
      : Promise.resolve({}),
  ]);

  const context: Omit<FactoryContext, 'alias'> = {
    userDocRoot,
    config,
    routeService,
    pluginDriver,
  };
  return {
    plugins: [
      ...(isPluginIncluded(config, PLUGIN_REACT_NAME) ? [] : [pluginReact()]),
      ...(imageSizeLoader
        ? [
            {
              name: 'rspress:image-dimensions',
              setup(api) {
                api.onBeforeBuild(imageSizeLoader.clear);
                api.onBeforeDevCompile(imageSizeLoader.clear);
              },
            } satisfies RsbuildPlugin,
          ]
        : []),
      // --- Virtual module plugins: begin ---
      // i18n text and development cache invalidation.
      rsbuildPluginI18n({ pluginDriver }),
      // Page data and search index generation.
      rsbuildPluginDocVM({
        config,
        pluginDriver,
        routeService,
        userDocRoot,
      }),
      // Shared runtime modules and modules contributed by Rspress plugins.
      pluginVirtualModule({
        tempDir: '.rspress/runtime',
        virtualModules: {
          /**
           * Load social links in compile time for treeshaking
           */
          ...socialLinksVMPlugin(context),
          /**
           * Generate global components from config and plugins
           */
          ...globalUIComponentsVMPlugin(context),
          /**
           * Generate global styles from config and plugins
           */
          ...globalStylesVMPlugin(context),
          /**
           * Generate search hook module
           */
          ...searchHookVMPlugin(context),
          /**
           * Generate route list for client and server runtime
           */
          ...routeListVMPlugin(context),
          /**
           *  Get virtual modules from plugins
           */
          ...(await getVirtualModulesFromPlugins(pluginDriver)),
          /**
           * Serialize site data (rspress.config.ts) to runtime
           */
          ...siteDataVMPlugin(context),
        },
      }),
      // --- Virtual module plugins: end ---
      config.sitemap ? rsbuildPluginSitemap({ config, routeService }) : null,
      enableSSG && config.ssg
        ? rsbuildPluginSSG({
            routeService,
            config,
            routeChunkAssets,
          })
        : rsbuildPluginCSR({
            routeService,
            config,
            routeChunkAssets,
          }),
      enableSSG && config.llms
        ? rsbuildPluginSSGMD({
            routeService,
            config,
          })
        : null,
    ],
    server: {
      port:
        !isProduction() && process.env.PORT
          ? Number(process.env.PORT)
          : undefined,
      publicDir: {
        name: path.join(userDocRoot, PUBLIC_DIR),
      },
      ...(base.length > 0 ? { base: removeTrailingSlash(base) } : {}),
    },
    dev: {
      lazyCompilation: process.env.RSPRESS_LAZY_COMPILATION !== 'false', // This is an escape hatch for playwright test, playwright does not support lazyCompilation
      cliShortcuts: true,
      ...(restart
        ? {
            watchFiles: {
              paths: userDocRoot,
              type: 'restart' as const,
              events: ['add', 'unlink'],
              options: {
                ignored: [
                  '**/node_modules/**',
                  '**/.git/**',
                  '**/.DS_Store/**',
                  // These files are handled by the dev server middleware.
                  path.join(userDocRoot, PUBLIC_DIR),
                ],
              },
            },
          }
        : {}),
    },
    html: {
      title: config?.title ?? DEFAULT_TITLE,
      favicon: normalizeIcon(config?.icon),
      template: TEMPLATE_PATH,
      tags: [
        localeRedirectScript
          ? {
              tag: 'script',
              children: localeRedirectScript,
              append: false,
            }
          : null!,
        normalizeDarkMode(config.themeConfig?.darkMode) !== 'force-light'
          ? {
              tag: 'script',
              children: getInlineThemeScript(config.themeConfig?.darkMode),
              append: false,
            }
          : null!,
      ].filter(Boolean),
    },
    output: {
      assetPrefix,
      distPath: {
        // just for rsbuild preview
        root: outDir,
      },
    },
    resolve: {
      alias: {
        '@mdx-js/react': require.resolve('@mdx-js/react'),
        'react-lazy-with-preload': require.resolve('react-lazy-with-preload'),
        // single runtime
        '@theme': [CUSTOM_THEME_DIR, DEFAULT_THEME],
        '@rspress/core/theme': [CUSTOM_THEME_DIR, DEFAULT_THEME],

        '@theme-original': DEFAULT_THEME,
        '@rspress/core/theme-original': DEFAULT_THEME,

        '@rspress/core/runtime': path.join(
          PACKAGE_ROOT,
          'dist/runtime/index.js',
        ),
        '@rspress/core/shiki-transformers': path.join(
          PACKAGE_ROOT,
          'dist/shiki-transformers.js',
        ),
      },
    },
    source: {
      preEntry: [
        // ensure CSS orders and access @theme before @rspress/theme-default to avoid circular dependency
        path.join(DEFAULT_THEME, './styles/index.js'), // 1. @rspress/theme-default global styles
        'virtual-global-styles', // 2. virtual-global-styles
        '@theme', // 3. import './index.css'; from 'theme/index.tsx'
      ],
      include: [PACKAGE_ROOT],
      define: {
        'import.meta.env.ENABLE_WEBMCP': JSON.stringify(
          config.webMcp !== false,
        ),
        'import.meta.env.WEBMCP_EXPOSED_TO': JSON.stringify(
          typeof config.webMcp === 'object'
            ? (config.webMcp.exposedTo ?? [])
            : [],
        ),
        'import.meta.env.ENABLE_LLMS_UI': JSON.stringify(enableLlmsUI),
        'import.meta.env.ENABLE_LLMS_HINT': JSON.stringify(enableLlmsHint),
        'import.meta.env.ENABLE_SSG_MD': JSON.stringify(
          Boolean(enableSSG && config.llms),
        ),
      },
    },
    performance: {
      // Keep this default at the top-level Rsbuild config so user
      // `builderConfig.performance.printFileSize` can override it through
      // mergeRsbuildConfig. Environment-level defaults are harder to override
      // from the user's shared builderConfig.
      printFileSize: {
        detail: false,
        compressed: true,
      },
      ...(process.env.RSPRESS_PERSISTENT_CACHE !== 'false'
        ? {
            buildCache: {
              buildDependencies: [
                fileURLToPath(import.meta.url), // this file, __filename
              ],
              cacheDigest: [
                // Other configuration files which are not included in rspress.config.ts should be added to cacheDigest
                // 1 routeService glob
                routeService.generateRoutesCode(),
                // 2. auto-nav-sidebar _nav.json or _meta.json
                JSON.stringify(
                  config.themeConfig?.locales?.map(i => ({
                    nav: i.nav,
                    sidebar: i.sidebar,
                  })) ?? {
                    nav: config.themeConfig?.nav,
                    sidebar: config.themeConfig?.sidebar,
                  },
                ),

                // add rspress version to persistent cache digest to make it more safe
                rspressVersion,
              ],
            },
          }
        : {}),
    },
    splitChunks: {
      cacheGroups: {
        // extract all CSS into a single file
        // ensure CSS in async chunks can be loaded for SSG
        styles: {
          name: 'styles',
          minSize: 0,
          chunks: 'all',
          test: /\.(?:css|less|sass|scss)$/,
          priority: 99,
        },
      },
    },
    tools: {
      rspack: {
        experiments: {
          runtimeMode: 'rspack',
        },
      },
      swc: {
        jsc: {
          transform: {
            // https://github.com/web-infra-dev/rspack/pull/12668
            verbatimModuleSyntax: false,
          },
        },
      },
      bundlerChain(chain, { CHAIN_ID, environment }) {
        const isSsg = environment.name === 'node';
        const isSsgMd = environment.name === 'node_md';
        const jsModuleRule = chain.module
          .rule(CHAIN_ID.RULE.JS)
          .oneOfs.get(CHAIN_ID.ONE_OF.JS_MAIN);

        const swcLoaderOptions = jsModuleRule
          .use(CHAIN_ID.USE.SWC)
          .get('options');

        chain.module
          .rule('mdx')
          .test(MDX_OR_MD_REGEXP)
          .resolve.merge({
            conditionNames: jsModuleRule.resolve.conditionNames.values(),
            mainFields: jsModuleRule.resolve.mainFields.values(),
          })
          .end()
          .oneOf('mdx-raw')
          .type('asset/source')
          .resourceQuery(RAW_QUERY_REGEXP)
          .end()
          .oneOf('mdx')
          .type('javascript/auto')
          .use('builtin:swc-loader')
          .loader('builtin:swc-loader')
          .options(swcLoaderOptions)
          .end()
          .use('mdx-loader')
          .loader(
            path.join(
              path.dirname(fileURLToPath(import.meta.url)),
              'mdx/loader.js',
            ),
          )
          .options({
            config,
            docDirectory: userDocRoot,
            routeService,
            pluginDriver,
            isSsgMd,
            imageSizeLoader,
          })
          .end();

        // chain.experiments({
        //   // Enable native watcher by default unless RSPRESS_NATIVE_WATCHER is set to 'false'
        //   ...chain.get('experiments'),
        //   nativeWatcher: process.env.RSPRESS_NATIVE_WATCHER !== 'false',
        // });

        if (chain.plugins.has(CHAIN_ID.PLUGIN.REACT_FAST_REFRESH)) {
          chain.plugin(CHAIN_ID.PLUGIN.REACT_FAST_REFRESH).tap(options => {
            options[0] ??= {};
            options[0].test = [/\.([cm]js|[jt]sx?|flow)$/i, MDX_OR_MD_REGEXP];
            options[0].include = [
              /\.([cm]js|[jt]sx?|flow)$/i,
              MDX_OR_MD_REGEXP,
            ];
            return options;
          });
        }

        chain.resolve.extensions.prepend('.md').prepend('.mdx').prepend('.mjs');

        chain.module
          .rule('rspress-css-virtual-module')
          .test(/\.rspress[\\/]runtime[\\/]virtual-global-styles/)
          .merge({ sideEffects: true });

        if (isSsg || isSsgMd) {
          chain.optimization.splitChunks({});
        }

        if (isSsg) {
          chain.output.filename(
            `${NODE_SSG_BUNDLE_FOLDER}/${NODE_SSG_BUNDLE_NAME}`,
          );
          chain.output.chunkFilename(`${NODE_SSG_BUNDLE_FOLDER}/[name].cjs`);
        } else if (isSsgMd) {
          chain.output.filename(
            `${NODE_SSG_MD_BUNDLE_FOLDER}/${NODE_SSG_MD_BUNDLE_NAME}`,
          );
          chain.output.chunkFilename(`${NODE_SSG_MD_BUNDLE_FOLDER}/[name].cjs`);
        }
      },
    },
    environments: {
      web: {
        resolve: {
          alias: {
            ...reactCSRAlias,
            ...reactRouterDomAlias,
          },
        },
        source: {
          entry: {
            // Markdown-only rendering still emits CSR HTML without content to hydrate.
            index:
              enableSSG && config.ssg && isProduction()
                ? SSR_CLIENT_ENTRY
                : CSR_CLIENT_ENTRY,
          },
          define: {
            // import.meta.env.SSR is built in Rsbuild v2.0.7
            // https://github.com/web-infra-dev/rsbuild/pull/7700
            'process.env.__SSR__': JSON.stringify(false),
            'process.env.__SSR_MD__': JSON.stringify(false),
            'import.meta.env.SSG_MD': JSON.stringify(false),
          },
        },
        output: {
          target: 'web',
          distPath: {
            root: outDir,
          },
        },
        tools: {
          rspack: {
            plugins: [routeChunkAssets],
            node: {
              __dirname: 'mock',
              __filename: 'mock',
            },
          },
        },
      },
      ...(enableSSG && config.ssg
        ? {
            node: {
              resolve: {
                alias: {
                  ...reactSSRAlias,
                  ...reactRouterDomAlias,
                },
              },
              source: {
                entry: {
                  index: SSR_SERVER_ENTRY,
                },
                define: {
                  'process.env.__SSR__': JSON.stringify(true),
                  'process.env.__SSR_MD__': JSON.stringify(false),
                  'import.meta.env.SSG_MD': JSON.stringify(false),
                },
              },
              tools: {
                rspack: {
                  optimization: NODE_RSPACK_OPTIMIZATION,
                },
              },
              output: {
                emitAssets: false,
                target: 'node',
                module: false,
                minify: false,
              },
            },
          }
        : {}),
      ...(enableSSG && config.llms
        ? {
            node_md: {
              resolve: {
                alias: {
                  ...reactSSRAlias,
                  ...reactRouterDomAlias,
                  ...reactRenderToMarkdownAlias,
                },
              },
              tools: {
                rspack: {
                  optimization: NODE_RSPACK_OPTIMIZATION,
                },
              },
              source: {
                entry: {
                  index: SSG_MD_SERVER_ENTRY,
                },
                define: {
                  'process.env.__SSR__': JSON.stringify(true),
                  'process.env.__SSR_MD__': JSON.stringify(true),
                  'import.meta.env.SSG_MD': JSON.stringify(true),
                  'import.meta.env.ENABLE_LLMS_HINT': JSON.stringify(
                    isLlmsHintEnabled(config, enableSSG, 'markdown'),
                  ),
                },
              },
              output: {
                emitAssets: false,
                target: 'node',
                module: false,
                minify: false,
              },
            },
          }
        : {}),
    },
  };
}

export async function initRsbuild(
  rootDir: string,
  configResult: LoadConfigResult<UserConfig>,
  pluginDriver: PluginDriver,
  routeService: RouteService,
  enableSSG: boolean,
  options: {
    extraRsbuildConfig?: RsbuildConfig;
    restart?: RestartFn;
  } = {},
): Promise<RsbuildInstance> {
  const { content: config } = configResult;
  const userDocRoot = path.resolve(rootDir || config.root!);

  hintBuilderPluginsBreakingChange(config);

  const { createRsbuild, mergeRsbuildConfig } = await import('@rsbuild/core');

  const internalRsbuildConfig = await createInternalBuildConfig(
    userDocRoot,
    config,
    enableSSG,
    routeService,
    pluginDriver,
    options.restart,
  );

  const rsbuildConfig = mergeRsbuildConfig(
    internalRsbuildConfig,
    ...(pluginDriver.getPlugins()?.map(plugin => plugin.builderConfig ?? {}) ||
      []),
    config.builderConfig || {},
    options.extraRsbuildConfig || {},
  );

  const rsbuild = await createRsbuild({
    callerName: 'rspress',
    restart: options.restart,
    config: {
      ...configResult,
      content: rsbuildConfig,
    },
  });

  // Use the resolved environment options so shared and environment-level
  // printFileSize overrides keep Rsbuild's reporting behavior.
  rsbuild.modifyEnvironmentConfig({
    order: 'post',
    handler(config) {
      config.performance.printFileSize = withFileSizeSummary(
        config.performance.printFileSize,
      );
    },
  });

  return rsbuild;
}

import path from 'node:path';
import type { RsbuildPlugin } from '@rsbuild/core';
import type {
  Nav,
  NavItem,
  NavItemWithLink,
  PageIndexInfo,
  RouteMeta,
  RouteService,
  RspressPlugin,
  Sidebar,
  SidebarDivider,
  SidebarGroup,
  SidebarItem,
  SidebarSectionHeader,
} from '@rspress/core';
import { getSidebarDataGroup, logger, matchPath } from '@rspress/core';
import {
  generateLlmsFullTxt,
  generateLlmsTxt,
  routePathToMdPath,
} from './llmsTxt';
import { normalizeMdFile } from './normalizeMdFile';
import type {
  Options,
  RspressPluginLlmsOptions,
  rsbuildPluginLlmsOptions,
} from './types';

function resolveNavForVersion(
  nav: { nav: Nav; lang: string }[],
  version: string,
  defaultVersion: string,
): (NavItemWithLink & { lang: string })[] {
  return nav
    .flatMap(({ nav, lang }) => {
      let navArray: NavItem[];
      if (Array.isArray(nav)) {
        navArray = nav;
      } else {
        // nav is { [version]: NavItem[] } or { default: NavItem[] }
        const navObj = nav as Record<string, NavItem[]>;
        navArray =
          navObj[version] ?? navObj[defaultVersion] ?? navObj.default ?? [];
      }
      return navArray.map(
        item => ({ ...item, lang }) as NavItemWithLink & { lang: string },
      );
    })
    .filter(i => i.activeMatch || i.link);
}

const rsbuildPluginLlms = ({
  docDirectory,
  disableSSGRef,
  baseRef,
  pageDataList,
  routes,
  titleRef,
  descriptionRef,
  langRef,
  siteOriginRef,
  sidebar,
  routeServiceRef,
  nav,
  versionsRef,
  defaultVersionRef,
  rspressPluginOptions,
  index = 0,
}: rsbuildPluginLlmsOptions): RsbuildPlugin => ({
  name: `rsbuild-plugin-llms-${index}`,
  async setup(api) {
    const {
      llmsTxt = {
        name: 'llms.txt',
      },
      mdFiles = {
        mdxToMd: false,
        remarkPlugins: [],
      },
      llmsFullTxt = {
        name: 'llms-full.txt',
      },
      include,
      exclude,
    } = rspressPluginOptions;

    api.onBeforeBuild(async () => {
      const disableSSG = disableSSGRef.current;
      const versions = versionsRef.current;
      const defaultVersion = defaultVersionRef.current;
      const isMultiVersion = versions.length > 0;

      const newPageDataList = mergeRouteMetaWithPageData(
        routes,
        pageDataList,
        langRef.current,
        include,
        exclude,
      );

      // Normalize md content first so it can be used by both mdFiles and llmsFullTxt
      const mdContents: Record<string, string> = {};
      await Promise.all(
        [...newPageDataList.values()].map(async pageData => {
          const content = pageData._flattenContent ?? pageData.content;
          const filepath = pageData._filepath;
          const isMD = path.extname(filepath).slice(1) !== 'mdx';
          let mdContent: string | Buffer;
          try {
            mdContent = await normalizeMdFile(
              docDirectory,
              content,
              filepath,
              routeServiceRef.current!,
              baseRef.current,
              siteOriginRef.current,
              typeof mdFiles !== 'boolean'
                ? (mdFiles?.mdxToMd ?? false)
                : false,
              isMD,
              typeof mdFiles !== 'boolean'
                ? (mdFiles?.remarkPlugins ?? [])
                : [],
            );
          } catch (e) {
            logger.debug('normalizeMdFile failed', pageData.routePath, e);
            mdContent = content;
          }
          const outFilePath = routePathToMdPath(pageData.routePath, '');
          const mdContentStr = mdContent.toString();
          mdContents[outFilePath] = mdContentStr;
          (pageData as any).mdContent = mdContentStr;
        }),
      );

      const versionList = isMultiVersion ? versions : [''];

      for (const version of versionList) {
        const navList = resolveNavForVersion(nav, version, defaultVersion);

        // Filter pages for this version
        const versionPages = isMultiVersion
          ? new Map(
              [...newPageDataList.entries()].filter(
                ([, pageData]) => pageData.version === version,
              ),
            )
          : newPageDataList;

        const others: PageIndexInfo[] = [];
        const pageArray: PageIndexInfo[][] = new Array(navList.length)
          .fill(0)
          .map(() => []);
        const navMatchers = navList.map(
          navItem =>
            new RegExp(
              (navItem.activeMatch ?? navItem.link).replace(/\.html$/, ''),
            ),
        );

        versionPages.forEach(pageData => {
          const { routePath, lang } = pageData;

          for (let i = 0; i < pageArray.length; i++) {
            const pageArrayItem = pageArray[i];
            const navItem = navList[i];
            if (lang === navItem.lang && navMatchers[i].test(routePath)) {
              pageArrayItem.push(pageData);
              return;
            }
          }
          others.push(pageData);
        });

        for (const array of pageArray) {
          organizeBySidebar(sidebar, array);
        }

        const versionPrefix =
          isMultiVersion && version !== defaultVersion ? `${version}/` : '';

        if (llmsTxt) {
          const name = `${versionPrefix}${llmsTxt.name}`;
          const llmsTxtContent = generateLlmsTxt(
            pageArray,
            navList,
            others,
            llmsTxt,
            titleRef.current,
            descriptionRef.current,
            baseRef.current,
            siteOriginRef.current,
          );
          api.processAssets(
            {
              environments: disableSSG ? ['web'] : ['node'],
              stage: 'additional',
            },
            async ({ compilation, sources }) => {
              const source = new sources.RawSource(llmsTxtContent);
              compilation.emitAsset(name, source);
            },
          );
        }

        if (llmsFullTxt) {
          const name = `${versionPrefix}${llmsFullTxt.name}`;
          const llmsFullTxtContent = generateLlmsFullTxt(
            pageArray,
            navList,
            others,
            baseRef.current,
            siteOriginRef.current,
          );
          api.processAssets(
            { targets: disableSSG ? ['web'] : ['node'], stage: 'additional' },
            async ({ compilation, sources }) => {
              const source = new sources.RawSource(llmsFullTxtContent);
              compilation.emitAsset(name, source);
            },
          );
        }
      }

      if (mdFiles) {
        api.processAssets(
          {
            environments: disableSSG ? ['web'] : ['node'],
            stage: 'additional',
          },
          async ({ compilation, sources }) => {
            if (mdFiles) {
              Object.entries(mdContents).forEach(([outFilePath, content]) => {
                const source = new sources.RawSource(content);
                compilation.emitAsset(`.${outFilePath}`, source);
              });
            }
          },
        );
      }
    });
  },
});

function mergeRouteMetaWithPageData(
  routeMetaList: RouteMeta[],
  pageDataList: PageIndexInfo[],
  lang: string | undefined,
  include: Options['include'],
  exclude: Options['exclude'],
): Map<string, PageIndexInfo> {
  const m = new Map<string, PageIndexInfo>(
    pageDataList
      .filter(pageData => {
        if (include) {
          return include({ page: pageData });
        }
        if (lang) {
          return pageData.lang === lang;
        }
        return true;
      })
      .filter(pageData => {
        if (exclude) {
          return !exclude({ page: pageData });
        }
        return true;
      })
      .map(pageData => [pageData.routePath, pageData]),
  );
  const mergedPageDataList = new Map<string, PageIndexInfo>();

  routeMetaList.forEach(routeMeta => {
    const pageData = m.get(routeMeta.routePath);
    if (pageData) {
      mergedPageDataList.set(routeMeta.routePath, pageData);
    }
  });
  return mergedPageDataList;
}

function flatSidebar(
  sidebar: (
    SidebarGroup | SidebarItem | SidebarDivider | SidebarSectionHeader | string
  )[],
): string[] {
  if (!sidebar) {
    return [];
  }
  return sidebar
    .flatMap(i => {
      if (typeof i === 'string') {
        return i;
      }
      if ('link' in i && typeof i.link === 'string') {
        return [i.link, ...flatSidebar((i as any)?.items ?? [])];
      }
      if ('items' in i && Array.isArray(i.items)) {
        return flatSidebar(i.items);
      }
      return undefined;
    })
    .filter(Boolean) as string[];
}

const DYNAMIC_ROUTE_PATTERN = /\*$|\/:[\w-]+|\/[\w-]+\?(?:\/|$)/;

// Normalize a sidebar link for comparison:
// - Remove .html suffix (added by normalizeThemeConfig with cleanUrls=false)
// - Normalize /index suffix → / (RouteService represents index pages as /parent/)
const normalizeOrderLink = (p: string) =>
  p.replace(/\.html$/, '').replace(/\/index$/, '/');

const toStaticPatternKey = (p: string) =>
  p.replace(/\/+$/, '').replace(/^\/*/, '/').toLowerCase();

const toStaticRouteKey = (routePath: string) =>
  (routePath.length > 1 && routePath.endsWith('/')
    ? routePath.slice(0, -1)
    : routePath
  ).toLowerCase();

function createSidebarOrderLookup(orderList: string[]) {
  const staticOrderMap = new Map<string, number>();
  const dynamicOrders: Array<{ index: number; pattern: string }> = [];

  for (let i = 0; i < orderList.length; i++) {
    const normalized = normalizeOrderLink(orderList[i]);
    if (DYNAMIC_ROUTE_PATTERN.test(normalized)) {
      dynamicOrders.push({ index: i, pattern: normalized });
    } else {
      const key = toStaticPatternKey(normalized);
      if (!staticOrderMap.has(key)) {
        staticOrderMap.set(key, i);
      }
    }
  }

  return (routePath: string): number => {
    const staticIndex = routePath.startsWith('/')
      ? (staticOrderMap.get(toStaticRouteKey(routePath)) ??
        Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER;

    for (const dynamicOrder of dynamicOrders) {
      if (dynamicOrder.index >= staticIndex) {
        break;
      }
      if (matchPath(dynamicOrder.pattern, routePath)) {
        return dynamicOrder.index;
      }
    }

    return staticIndex;
  };
}

function organizeBySidebar(sidebar: Sidebar, pages: PageIndexInfo[]) {
  if (pages.length === 0) {
    return;
  }
  const currSidebar = getSidebarDataGroup(sidebar as any, pages[0].routePath);
  if (currSidebar.length === 0) {
    return;
  }

  const getOrderIndex = createSidebarOrderLookup(flatSidebar(currSidebar));
  const pageOrder = new Map(pages.map(p => [p, getOrderIndex(p.routePath)]));
  pages.sort((a, b) => pageOrder.get(a)! - pageOrder.get(b)!);
}

function getDefaultOptions(
  lang: string | undefined,
  langs: string[],
): RspressPluginLlmsOptions {
  if (!lang || langs.length === 0) {
    return {};
  }
  return langs.map(l => {
    if (l === lang) {
      return {
        llmsTxt: {
          name: 'llms.txt',
        },
        llmsFullTxt: {
          name: 'llms-full.txt',
        },
      };
    }
    return {
      llmsTxt: {
        name: `${l}/llms.txt`,
      },
      llmsFullTxt: {
        name: `${l}/llms-full.txt`,
      },
      include({ page }: { page: PageIndexInfo }) {
        return page.lang === l;
      },
    };
  });
}

/**
 * A plugin for rspress to generate llms.txt, llms-full.txt, md files to let llm understand your website.
 */
export function pluginLlms(options?: RspressPluginLlmsOptions): RspressPlugin {
  const baseRef: { current: string } = { current: '' };
  const docDirectoryRef: { current: string } = { current: '' };
  const titleRef: { current: string | undefined } = { current: '' };
  const descriptionRef: { current: string | undefined } = { current: '' };
  const langRef: { current: string | undefined } = { current: '' };
  const siteOriginRef: { current: string | undefined } = { current: '' };
  const pageDataList: PageIndexInfo[] = [];
  const routes: RouteMeta[] = [];
  const sidebar: Sidebar = {};
  const disableSSGRef: { current: boolean } = { current: false };
  const nav: {
    nav: Nav;
    lang: string;
  }[] = [];
  const routeServiceRef: { current: RouteService | undefined } = {
    current: undefined,
  };
  const versionsRef: { current: string[] } = { current: [] };
  const defaultVersionRef: { current: string } = { current: '' };

  return {
    name: '@rspress/plugin-llms',
    extendPageData(pageData, isProd) {
      if (isProd) {
        pageDataList.push(pageData);
      }
    },
    routeServiceGenerated(routeService, isProd) {
      if (isProd) {
        routeServiceRef.current = routeService;
      }
    },
    routeGenerated(_routes, isProd) {
      if (isProd) {
        routes.push(..._routes);
      }
    },
    config(config) {
      config.themeConfig = config.themeConfig || {};
      config.themeConfig.locales =
        config.themeConfig.locales || config.locales || [];

      const langs = config.themeConfig.locales.map(locale => locale.lang);
      let mergedOptions: RspressPluginLlmsOptions;
      if (options === undefined) {
        mergedOptions = getDefaultOptions(config.lang, langs);
      } else {
        mergedOptions = options;
      }

      if (!config.builderConfig) {
        config.builderConfig = {};
      }
      if (!config.builderConfig.plugins) {
        config.builderConfig.plugins = [];
      }

      const docDirectory = config.root!;
      baseRef.current = config.base ?? '/';
      siteOriginRef.current = config.siteOrigin;

      config.builderConfig.plugins.push(
        ...(Array.isArray(mergedOptions)
          ? mergedOptions.map((item, index) => {
              return rsbuildPluginLlms({
                docDirectory,
                pageDataList,
                routes,
                titleRef,
                descriptionRef,
                langRef,
                siteOriginRef,
                sidebar,
                routeServiceRef,
                nav,
                versionsRef,
                defaultVersionRef,
                baseRef,
                disableSSGRef,
                rspressPluginOptions: item,
                index,
              });
            })
          : [
              rsbuildPluginLlms({
                docDirectory,
                pageDataList,
                routes,
                titleRef,
                descriptionRef,
                langRef,
                siteOriginRef,
                sidebar,
                routeServiceRef,
                nav,
                versionsRef,
                defaultVersionRef,
                baseRef,
                disableSSGRef,
                rspressPluginOptions: mergedOptions,
              }),
            ]),
      );
      return config;
    },
    beforeBuild(config) {
      disableSSGRef.current = config.ssg === false;

      const locales = config.themeConfig?.locales;
      const isMultiLang = locales && locales.length > 0;
      const sidebars = isMultiLang
        ? locales.map(i => i.sidebar)
        : [config.themeConfig?.sidebar];

      const configSidebar = sidebars.reduce((prev: Sidebar, curr) => {
        Object.assign(prev, curr);
        return prev;
      }, {} as Sidebar);
      Object.assign(sidebar, configSidebar);

      const configNav = (
        isMultiLang
          ? locales
              .filter(i => Boolean(i.nav))
              .map(i => ({ nav: i.nav, lang: i.lang }))
          : [{ nav: config.themeConfig?.nav, lang: config.lang ?? '' }]
      ) as {
        nav: Nav;
        lang: string;
      }[];
      nav.push(...configNav);

      titleRef.current = config.title;
      descriptionRef.current = config.description;
      langRef.current = config.lang ?? '';
      siteOriginRef.current = config.siteOrigin;
      baseRef.current = config.base ?? '/';
      docDirectoryRef.current = config.root ?? 'docs';

      if (config.multiVersion) {
        versionsRef.current = config.multiVersion.versions || [];
        defaultVersionRef.current = config.multiVersion.default || '';
      }
    },
  };
}

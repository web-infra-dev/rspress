import {
  getSidebarDataGroup,
  type NavItem,
  type NavItemWithLink,
  type Sidebar,
  type SidebarDivider,
  type SidebarGroup,
  type SidebarItem,
  type SidebarSectionHeader,
  type UserConfig,
} from '@rspress/shared';
import { matchPath } from 'react-router-dom';
import { getLlmsOutputPrefix } from '../../../ssgMdPaths';
import type { RouteService } from '../../route/RouteService';
import { generateLlmsFullTxt, generateLlmsTxt } from './llmsTxt';

export async function emitLlmsTxt(
  config: UserConfig,
  routeService: RouteService,
  emitAsset: (assetName: string, content: string | Buffer) => void,
  mdContents: Map<string, string>,
) {
  const base = config.base ?? '/';
  const locales = config.themeConfig?.locales;
  const isMultiLang = locales && locales.length > 0;

  const defaultLang = routeService.getDefaultLang();
  const langs = [...new Set([defaultLang, ...routeService.getLangs()])];
  const defaultVersion = routeService.getDefaultVersion();
  const versions = routeService.getVersions();
  const isMultiVersion = versions.length > 0;

  // Collect raw nav configs per lang
  const rawNavConfigs = isMultiLang
    ? locales
        .filter(i => Boolean(i.nav))
        .map(i => ({ nav: i.nav!, lang: i.lang }))
    : config.themeConfig?.nav
      ? [{ nav: config.themeConfig.nav, lang: config.lang ?? '' }]
      : [];

  // Collect sidebars
  const sidebars = isMultiLang
    ? locales.map(i => i.sidebar)
    : [config.themeConfig?.sidebar];

  const sidebar = sidebars.reduce((prev: Sidebar, curr) => {
    Object.assign(prev, curr);
    return prev;
  }, {} as Sidebar);

  // Resolve nav for a specific version
  function resolveNavForVersion(
    version: string,
  ): (NavItemWithLink & { lang: string })[] {
    return rawNavConfigs
      .flatMap(({ nav, lang }) => {
        let navArray: NavItem[];
        if (Array.isArray(nav)) {
          navArray = nav;
        } else {
          // nav is { [version]: NavItem[] } or { default: NavItem[] }
          navArray = nav[version] ?? nav[defaultVersion] ?? nav.default ?? [];
        }
        return navArray.map(
          item => ({ ...item, lang }) as NavItemWithLink & { lang: string },
        );
      })
      .filter(i => i.activeMatch || i.link);
  }

  const allRoutes = routeService.getRoutes();

  // Generate llms files for a specific lang+version combination
  async function generateForLangVersion(lang: string, version: string) {
    const navList = resolveNavForVersion(version).filter(i => i.lang === lang);
    const navMatchers = navList.map(
      navItem =>
        new RegExp(
          (navItem.activeMatch ?? navItem.link).replace(/\.html$/, ''),
        ),
    );
    const routeGroups: string[][] = new Array(navList.length)
      .fill(0)
      .map(() => []);
    const others: string[] = [];

    allRoutes.forEach(routeMeta => {
      if (routeMeta.lang !== lang) {
        return;
      }
      if (isMultiVersion && routeMeta.version !== version) {
        return;
      }
      const { routePath } = routeMeta;

      for (let i = 0; i < routeGroups.length; i++) {
        if (navMatchers[i].test(routePath)) {
          routeGroups[i].push(routePath);
          return;
        }
      }
      others.push(routePath);
    });

    for (const routeGroup of routeGroups) {
      organizeBySidebar(sidebar, routeGroup);
    }

    const llmsTxtContent = await generateLlmsTxt(
      routeGroups,
      others,
      navList,
      config.title,
      config.description,
      base,
      config.siteOrigin,
      routeService,
      lang,
      version,
      typeof config.llms === 'object' ? config.llms.llmsTxt : undefined,
    );

    const llmsFullTxtContent = generateLlmsFullTxt(
      routeGroups,
      navList,
      others,
      base,
      config.siteOrigin,
      mdContents,
    );

    const prefix = getLlmsOutputPrefix(
      lang,
      version,
      defaultLang,
      defaultVersion,
    );

    emitAsset(`${prefix}llms.txt`, llmsTxtContent);
    emitAsset(`${prefix}llms-full.txt`, llmsFullTxtContent);
  }

  const versionList = isMultiVersion ? versions : [''];
  await Promise.all(
    versionList.flatMap(version =>
      langs.map(lang => generateForLangVersion(lang, version)),
    ),
  );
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

function organizeBySidebar(sidebar: Sidebar, routes: string[]) {
  if (routes.length === 0) {
    return;
  }
  const currSidebar = getSidebarDataGroup(sidebar as any, routes[0]);
  if (currSidebar.length === 0) {
    return;
  }

  const getOrderIndex = createSidebarOrderLookup(flatSidebar(currSidebar));
  const routeOrder = new Map(routes.map(r => [r, getOrderIndex(r)]));
  routes.sort((a, b) => routeOrder.get(a)! - routeOrder.get(b)!);
}

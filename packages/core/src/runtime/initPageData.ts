import {
  type BaseRuntimePageInfo,
  cleanUrl,
  type FrontMatterMeta,
  type Header,
  MDX_OR_MD_REGEXP,
  normalizeHref,
  type PageDataLegacy,
  removeHash,
} from '@rspress/shared';
import { pageData } from './hooks/usePages';
import { siteData } from './hooks/useSite';
import { pathnameToRouteService } from './route';
import { removeBase } from './utils';

type PageMeta = {
  title: string;
  headingTitle: string;
  toc: Header[];
  frontmatter: FrontMatterMeta;
};

export type Page = PageDataLegacy['page'];

const canonicalizePagePath = (p: string) =>
  // compat the path that has no / suffix and ignore case
  removeBase(
    normalizeHref(removeHash(p.replace(/\/$/, '').toLowerCase()), true),
  );

let cachedPageInfoMap:
  | {
      pages: BaseRuntimePageInfo[];
      length: number;
      base: string | undefined;
      map: Map<string, BaseRuntimePageInfo>;
    }
  | undefined;

function getPageInfoMap(): Map<string, BaseRuntimePageInfo> {
  const { pages } = pageData;
  const base = siteData?.base;
  if (
    cachedPageInfoMap &&
    cachedPageInfoMap.pages === pages &&
    cachedPageInfoMap.length === pages.length &&
    cachedPageInfoMap.base === base
  ) {
    return cachedPageInfoMap.map;
  }

  const map = new Map<string, BaseRuntimePageInfo>();
  for (const page of pages) {
    const key = canonicalizePagePath(page.routePath);
    if (!map.has(key)) {
      map.set(key, page);
    }
  }
  cachedPageInfoMap = { pages, length: pages.length, base, map };
  return map;
}

export async function initPageData(routePath: string): Promise<Page> {
  const matchedRoute = pathnameToRouteService(routePath);
  if (matchedRoute) {
    // Preload route component
    const mod = await matchedRoute.preload();
    const pagePath = cleanUrl(matchedRoute.filePath);
    const extractPageInfo: BaseRuntimePageInfo = getPageInfoMap().get(
      canonicalizePagePath(matchedRoute.path),
    )!;

    // FIXME: when sidebar item is configured as link string, the sidebar text won't updated when page title changed
    // Reason: The sidebar item text depends on pageData, which is not updated when page title changed, because the pageData is computed once when build
    const encodedPagePath = encodeURIComponent(pagePath);
    const meta: PageMeta =
      (
        mod.default as unknown as {
          __RSPRESS_PAGE_META: Record<string, PageMeta>;
        }
      ).__RSPRESS_PAGE_META?.[encodedPagePath] || ({} as PageMeta);
    // mdx loader will generate __RSPRESS_PAGE_META,
    // if the filePath don't match it, we can get meta from j(t)sx if we customize it
    const {
      toc = [],
      title = '',
      frontmatter = {},
      ...rest
    } = MDX_OR_MD_REGEXP.test(matchedRoute.filePath)
      ? meta
      : (mod as unknown as PageMeta);
    return {
      ...rest,
      pagePath,
      ...extractPageInfo,
      pageType: frontmatter?.pageType || 'doc',
      title,
      frontmatter,
      toc,
    };
  }

  let lang = siteData.lang || '';
  let version = siteData.multiVersion?.default || '';

  const path = routePath.replace(/^\//, '').split('/').slice(0, 2);

  if (siteData.locales.length) {
    const result = siteData.locales.find(({ lang }) => path.includes(lang));

    if (result) {
      lang = result.lang;
    }
  }

  if (siteData.multiVersion.versions) {
    const result = siteData.multiVersion.versions.find(version =>
      path.includes(version),
    );

    if (result) {
      version = result;
    }
  }

  // 404 Page
  return {
    pagePath: '',
    pageType: '404',
    routePath: '/404',
    lang,
    frontmatter: {},
    title: '404',
    toc: [],
    version,
    _filepath: '',
    _relativePath: '',
  };
}

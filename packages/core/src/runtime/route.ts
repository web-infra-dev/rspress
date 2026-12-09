import type { Route } from '@rspress/shared';
import { cleanUrl, normalizeHref } from '@rspress/shared';
import { routes } from 'virtual-routes';
import { siteData } from './hooks/useSite';
import { removeBase, removeTrailingSlash } from './utils';

/**
 * Normalize route path by:
 * 1. Decoding URI components
 * 2. Removing .html suffix
 * 3. Converting /index to /
 * 4. Converting to lowercase for case-insensitive matching
 *
 * Examples:
 * - /api/config → /api/config
 * - /api/config.html → /api/config
 * - /api/config/index → /api/config/
 * - /api/config/index.html → /api/config/
 * - /index.html → /
 * - /API/CONFIG → /api/config (case-insensitive)
 */
function normalizeRoutePath(routePath: string) {
  const decoded = routePath.includes('%')
    ? decodeURIComponent(routePath)
    : routePath;
  return cleanUrl(decoded)
    .replace(/\.html$/, '')
    .replace(/\/index$/, '/')
    .toLowerCase();
}

function normalizeRouteKey(routePath: string) {
  const normalized = normalizeRoutePath(routePath);
  return normalized.endsWith('/') ? normalized : `${normalized}/`;
}

/**
 * Simple implementation of matchPath to check if a pattern matches a pathname
 * Better performance alternative of `import { matchPath } from 'react-router-dom'`
 * @param pattern - The route pattern to match against
 * @param pathname - The pathname to check
 * @returns Match object if matched, null otherwise
 *
 * @example
 * matchPath('/api/config', '/api/config') // { path: '/api/config' }
 * matchPath('/api/config/', '/api/config') // { path: '/api/config/' }
 * matchPath('/api/config', '/api/other') // null
 */
export function matchPath(
  pattern: string,
  pathname: string,
): { path: string } | null {
  // Exact match (case-insensitive, trailing-slash insensitive)
  if (normalizeRouteKey(pattern) === normalizeRouteKey(pathname)) {
    return { path: pattern };
  }

  return null;
}

// Sort routes by path length (longest first) to preserve specificity,
// then index into a Map for O(1) exact lookups on both hits and misses.
function createRouteMap(routeList: Route[]): Map<string, Route> {
  const sortedRoutes = [...routeList].sort(
    (a, b) => (b.path || '').length - (a.path || '').length,
  );
  const map = new Map<string, Route>();
  for (const route of sortedRoutes) {
    const key = normalizeRouteKey(route.path || '');
    if (!map.has(key)) {
      map.set(key, route);
    }
  }
  return map;
}

const routeMap = createRouteMap(routes);

/**
 * this is a bridge of two core features Sidebar and RouteService
 * @param pathname useLocation().pathname
 * @returns
 */
export function pathnameToRouteService(pathname: string): Route | undefined {
  return routeMap.get(normalizeRouteKey(pathname));
}

/**
 * Redirects a pathname to the matching route's canonical URL with the History
 * API.
 *
 * The URL format follows the `cleanUrls` setting. Query strings, hashes, and
 * history state are preserved.
 *
 * @returns Whether the URL was updated.
 */
export function redirectToCleanUrl(
  location: Pick<Location, 'hash' | 'pathname' | 'search'>,
  history: Pick<History, 'replaceState' | 'state'>,
): boolean {
  if (siteData.route?.cleanUrlsRedirect === false) {
    return false;
  }

  const matchedRoute = pathnameToRouteService(removeBase(location.pathname));
  if (!matchedRoute) {
    return false;
  }

  const canonicalRoutePath = normalizeHref(
    matchedRoute.path,
    Boolean(siteData.route?.cleanUrls),
  );
  const canonicalPathname = `${removeTrailingSlash(
    siteData.base,
  )}${canonicalRoutePath}`;
  if (location.pathname === canonicalPathname) {
    return false;
  }

  history.replaceState(
    history.state,
    '',
    `${canonicalPathname}${location.search}${location.hash}`,
  );
  return true;
}

/**
 * link: /api/config
 * currentPathname:
 *  0. /api/config
 *  1. /api/config.html
 *  2. /api/config/
 *  3. /api/config/index
 *  4. /api/config/index.html
 * @param itemLink
 * @param currentPathname
 * @returns
 */
export function isActive(itemLink: string, currentPathname: string): boolean {
  // Strip hash and search parameters before comparing
  const linkMatched = matchPath(itemLink, currentPathname);
  return linkMatched !== null;
}

// The public config uses "prefetch" to match Link API naming in frameworks
// like Next.js and Nuxt:
// https://github.com/vercel/next.js/blob/b4b909bc9b6faa05cb4982e7fe516a89fd0e10d0/packages/next/src/client/components/app-router-instance.ts#L392-L438
// https://github.com/nuxt/nuxt/blob/252d77ed4f3255c5a818d3ff38f2234777716246/packages/nuxt/src/app/components/nuxt-link.ts#L410-L426
// Internally this helper keeps "preload" because it triggers Route.preload(),
// which dynamically loads the target page chunk.
export const preloadLink = (link: string) => {
  if (siteData?.route?.prefetchLink === false) {
    return;
  }

  const route = pathnameToRouteService(link);
  if (route) {
    route.preload();
  }
};

import type { RouteMeta, UserConfig } from '@rspress/shared';
import type { RouteChunkAssetsManifest } from '../../route/routeChunkAssets';
import type { AlternateLink } from '../alternateLinks';
import type { HtmlRenderContext } from '../htmlRenderContext';
import { renderConfigHead } from './configHead';
import { renderHreflangLinks } from './hreflang';
import { renderLlmsTxtLink } from './llmsTxt';
import { renderMarkdownAlternateLink } from './markdownAlternate';
import { renderRoutePreloadLinks } from './routePreload';

export { renderGeneratorMeta } from './generator';

export function renderHeadTags({
  head,
  route,
  alternateLinks,
  routeChunkAssets,
  context,
}: {
  head: UserConfig['head'];
  route: RouteMeta;
  alternateLinks: AlternateLink[];
  routeChunkAssets?: RouteChunkAssetsManifest;
  context?: HtmlRenderContext;
}): string {
  const hasRouteSource = 'absolutePath' in route;
  const ssgMdContext =
    hasRouteSource && context?.enableSsgMd ? context : undefined;
  return [
    renderRoutePreloadLinks(route.routePath, routeChunkAssets),
    hasRouteSource ? renderConfigHead(head, route) : '',
    renderHreflangLinks(alternateLinks),
    ssgMdContext
      ? renderMarkdownAlternateLink(route.routePath, ssgMdContext)
      : '',
    ssgMdContext ? renderLlmsTxtLink(route, ssgMdContext) : '',
  ].join('');
}

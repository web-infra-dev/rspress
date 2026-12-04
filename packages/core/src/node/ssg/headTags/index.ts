import type { RouteMeta, UserConfig } from '@rspress/shared';
import type { RouteChunkAssetsManifest } from '../../route/routeChunkAssets';
import type { AlternateLink } from '../alternateLinks';
import { renderConfigHead } from './configHead';
import { renderHreflangLinks } from './hreflang';
import { type LlmsDiscoveryOptions, renderLlmsTxtLink } from './llmsTxt';
import { renderMarkdownAlternateLink } from './markdownAlternate';
import { renderRoutePreloadLinks } from './routePreload';

export { renderGeneratorMeta } from './generator';
export type { LlmsDiscoveryOptions } from './llmsTxt';

export function renderHeadTags({
  head,
  route,
  alternateLinks,
  routeChunkAssets,
  llmsDiscovery,
}: {
  head: UserConfig['head'];
  route: RouteMeta;
  alternateLinks: AlternateLink[];
  routeChunkAssets?: RouteChunkAssetsManifest;
  llmsDiscovery?: LlmsDiscoveryOptions;
}): string {
  const hasRouteSource = 'absolutePath' in route;
  const discovery = hasRouteSource ? llmsDiscovery : undefined;
  return [
    renderRoutePreloadLinks(route.routePath, routeChunkAssets),
    hasRouteSource ? renderConfigHead(head, route) : '',
    renderHreflangLinks(alternateLinks),
    discovery
      ? renderMarkdownAlternateLink(
          route.routePath,
          discovery.base,
          discovery.siteOrigin,
        )
      : '',
    discovery ? renderLlmsTxtLink(route, discovery) : '',
  ].join('');
}

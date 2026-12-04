import type { RouteMeta, UserConfig } from '@rspress/shared';
import { APP_HTML_MARKER, HEAD_MARKER, META_GENERATOR } from '../constants';
import { renderLocalePage } from '../localeRedirect';
import type { RouteChunkAssetsManifest } from '../route/routeChunkAssets';
import type { AlternateLink } from './alternateLinks';
import {
  type LlmsDiscoveryOptions,
  renderGeneratorMeta,
  renderHeadTags,
} from './headTags';

export async function renderHtmlTemplate(
  htmlTemplate: string,
  head: UserConfig['head'],
  route: RouteMeta,
  appHtml: string = '',
  alternateLinks: AlternateLink[] = [],
  routeChunkAssets?: RouteChunkAssetsManifest,
  llmsDiscovery?: LlmsDiscoveryOptions,
) {
  const headHtml = renderHeadTags({
    head,
    route,
    alternateLinks,
    routeChunkAssets,
    llmsDiscovery,
  });

  return (
    renderLocalePage(htmlTemplate, route.lang, alternateLinks)
      // Don't use `string` as second param
      // To avoid some special characters transformed to the marker, such as `$&`, etc.
      .replace(APP_HTML_MARKER, () => appHtml)
      .replace(META_GENERATOR, renderGeneratorMeta)
      .replace(HEAD_MARKER, () => headHtml)
  );
}

import { posix } from 'node:path';
import type { RouteChunkAssetsManifest } from '../../route/routeChunkAssets';
import { routePath2HtmlFileName } from '../htmlFile';
import { escapeHtmlAttribute } from './attributes';

export function renderRoutePreloadLinks(
  routePath: string,
  manifest?: RouteChunkAssetsManifest,
): string {
  if (!manifest) return '';

  const assets = manifest.assets[routePath];
  if (!assets) return '';

  return assets
    .map(asset => {
      const href =
        manifest.assetPrefix === 'auto'
          ? posix.relative(
              posix.dirname(routePath2HtmlFileName(routePath)),
              asset,
            )
          : `${manifest.assetPrefix}${asset}`;
      const rel = manifest.isModule ? 'modulepreload' : 'preload';
      const as = manifest.isModule ? '' : ' as="script"';
      const crossOrigin = manifest.crossOriginLoading;
      const crossorigin =
        crossOrigin &&
        (manifest.isModule ||
          crossOrigin === 'use-credentials' ||
          /^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(href))
          ? ` crossorigin="${crossOrigin}"`
          : '';
      return `<link rel="${rel}" href="${escapeHtmlAttribute(href)}"${as}${crossorigin}>`;
    })
    .join('');
}

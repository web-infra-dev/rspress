import { getSsgMdAssetUrl, routePathToMdFilename } from '../../../ssgMdPaths';
import type { HtmlRenderContext } from '../htmlRenderContext';
import { escapeHtmlAttribute } from './attributes';

export function renderMarkdownAlternateLink(
  routePath: string,
  { base, siteOrigin }: HtmlRenderContext,
): string {
  const href = getSsgMdAssetUrl(
    routePathToMdFilename(routePath),
    base,
    siteOrigin,
  );
  return `<link rel="alternate" type="text/markdown" href="${escapeHtmlAttribute(href)}">`;
}

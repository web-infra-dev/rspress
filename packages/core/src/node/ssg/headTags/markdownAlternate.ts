import { getSsgMdAssetUrl, routePathToMdFilename } from '../../../ssgMdPaths';
import { escapeHtmlAttribute } from './attributes';

export function renderMarkdownAlternateLink(
  routePath: string,
  base?: string,
  siteOrigin?: string,
): string {
  const href = getSsgMdAssetUrl(
    routePathToMdFilename(routePath),
    base,
    siteOrigin,
  );
  return `<link rel="alternate" type="text/markdown" href="${escapeHtmlAttribute(href)}" data-rspress-llms>`;
}

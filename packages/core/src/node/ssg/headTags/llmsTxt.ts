import type { RouteMeta } from '@rspress/shared';
import { getLlmsOutputPrefix, getSsgMdAssetUrl } from '../../../ssgMdPaths';
import type { HtmlRenderContext } from '../htmlRenderContext';
import { escapeHtmlAttribute } from './attributes';

export function renderLlmsTxtLink(
  route: RouteMeta,
  { base, siteOrigin, defaultLang, defaultVersion }: HtmlRenderContext,
): string {
  const prefix = getLlmsOutputPrefix(
    route.lang,
    route.version,
    defaultLang,
    defaultVersion,
  );
  const href = getSsgMdAssetUrl(`${prefix}llms.txt`, base, siteOrigin);
  return `<link rel="describedby" href="${escapeHtmlAttribute(href)}">`;
}

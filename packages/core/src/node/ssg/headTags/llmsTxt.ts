import type { RouteMeta, UserConfig } from '@rspress/shared';
import { getLlmsOutputPrefix, getSsgMdAssetUrl } from '../../../ssgMdPaths';
import { escapeHtmlAttribute } from './attributes';

export type LlmsDiscoveryOptions = Pick<UserConfig, 'base' | 'siteOrigin'> & {
  defaultLang: string;
  defaultVersion: string;
};

export function renderLlmsTxtLink(
  route: RouteMeta,
  { base, siteOrigin, defaultLang, defaultVersion }: LlmsDiscoveryOptions,
): string {
  const prefix = getLlmsOutputPrefix(
    route.lang,
    route.version,
    defaultLang,
    defaultVersion,
  );
  const href = getSsgMdAssetUrl(`${prefix}llms.txt`, base, siteOrigin);
  return `<link rel="describedby" href="${escapeHtmlAttribute(href)}" data-rspress-llms>`;
}

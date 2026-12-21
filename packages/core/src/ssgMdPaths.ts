import { withBase, withSiteOrigin } from '@rspress/shared';

export function routePathToMdFilename(routePath: string): string {
  const filename = routePath.endsWith('/')
    ? `${routePath}index.md`
    : `${routePath}.md`;
  return filename.replace(/^\/+/, '');
}

export function getLlmsOutputPrefix(
  lang: string,
  version: string,
  defaultLang: string,
  defaultVersion: string,
): string {
  const versionPrefix =
    version && version !== defaultVersion ? `${version}/` : '';
  const langPrefix = lang && lang !== defaultLang ? `${lang}/` : '';
  return `${versionPrefix}${langPrefix}`;
}
export function getSsgMdAssetUrl(
  filename: string,
  base: string = '/',
  siteOrigin?: string,
): string {
  const pathname = filename.split('/').map(encodeURIComponent).join('/');
  return withSiteOrigin(`${withBase('/', base)}${pathname}`, siteOrigin);
}

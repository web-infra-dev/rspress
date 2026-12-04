import { pathToFileURL } from 'node:url';
import type { Route, RouteMeta, UserConfig } from '@rspress/shared';
import { logger } from '@rspress/shared/logger';
import {
  createHead,
  transformHtmlTemplate,
  type Unhead,
} from '@unhead/react/server';
import picocolors from 'picocolors';

import { hintSSGFailed } from '../logger/hint';
import type { RouteChunkAssetsManifest } from '../route/routeChunkAssets';
import type { AlternateLink } from './alternateLinks';
import type { LlmsDiscoveryOptions } from './headTags';
import { renderHtmlTemplate } from './renderHtmlTemplate';

interface SSRBundleExports {
  render: (pagePath: string, head: Unhead) => Promise<{ appHtml: string }>;
  routes: Route[];
}

export async function renderPage(
  route: RouteMeta,
  htmlTemplate: string,
  configHead: UserConfig['head'],
  ssrBundlePath: string,
  alternateLinks: AlternateLink[] = [],
  routeChunkAssets?: RouteChunkAssetsManifest,
  llmsDiscovery?: LlmsDiscoveryOptions,
) {
  let render: SSRBundleExports['render'];
  try {
    let { default: ssrExports } = await import(
      pathToFileURL(ssrBundlePath).toString()
    );

    if (ssrExports instanceof Promise) {
      ssrExports = await ssrExports;
    }

    render = ssrExports.render;
  } catch (e) {
    if (e instanceof Error) {
      logger.error(
        `Failed to load SSG bundle: ${picocolors.yellow(ssrBundlePath)}: ${e.message}`,
      );
      logger.debug(e);
      hintSSGFailed();
    }
    throw e;
  }
  const head = createHead();
  const { routePath, absolutePath } = route;
  let appHtml = '';
  if (render) {
    try {
      ({ appHtml } = await render(routePath, head));
    } catch (e) {
      if (e instanceof Error) {
        logger.error(
          `Page "${picocolors.yellow(routePath)}" SSG rendering failed.
${absolutePath ? picocolors.gray(`    File: ${absolutePath}\n`) : ''}    ${picocolors.gray(e.toString())}`,
        );
        throw e;
      }
    }
  }

  const replacedHtmlTemplate = await renderHtmlTemplate(
    htmlTemplate,
    configHead,
    route,
    appHtml,
    alternateLinks,
    routeChunkAssets,
    llmsDiscovery,
  );

  const html = await transformHtmlTemplate(head, replacedHtmlTemplate);
  return html;
}

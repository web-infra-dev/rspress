import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RouteMeta, UserConfig } from '@rspress/shared';
import { chunk } from '@rspress/shared/lodash-es';
import { logger } from '@rspress/shared/logger';
import pMap from 'p-map';
import picocolors from 'picocolors';

import { hintSSGFailed } from '../logger/hint';
import type { RouteService } from '../route/RouteService';
import type { RouteChunkAssetsManifest } from '../route/routeChunkAssets';
import {
  createAlternateLinksByRoute,
  type AlternateLinksByRoute,
} from './alternateLinks';
import type { LlmsDiscoveryOptions } from './headTags';
import { routePath2HtmlFileName } from './htmlFile';
import { renderHtmlTemplate } from './renderHtmlTemplate';
import { renderPage } from './renderPage';
import {
  getNumberOfThreads,
  SSGConcurrency,
  SSGWorkerThreadRecyclerMaxMemory,
  SSGWorkerThreadTaskSize,
} from './ssgEnv';

function getLlmsDiscoveryOptions(
  routeService: RouteService,
  config: UserConfig,
): LlmsDiscoveryOptions | undefined {
  if (!config.llms) return;

  return {
    base: config.base,
    siteOrigin: config.siteOrigin,
    defaultLang: routeService.getDefaultLang(),
    defaultVersion: routeService.getDefaultVersion(),
  };
}

export async function renderPages(
  routeService: RouteService,
  config: UserConfig,
  ssrBundlePath: string,
  htmlTemplate: string,
  emitAsset: (assetName: string, content: string | Buffer) => void,
  workerOutputDistPath?: string,
  routeChunkAssets?: RouteChunkAssetsManifest,
) {
  const startTime = Date.now();
  const ssg = config.ssg ?? true;
  const llmsDiscovery = getLlmsDiscoveryOptions(routeService, config);

  try {
    const routes = routeService.getRoutes();
    const alternateLinksByRoute = createAlternateLinksByRoute(routes, config);
    if (!routeService.isExistRoute('/404')) {
      // @ts-expect-error 404 page has no absolutePath attribute, so it is special
      routes.push({ routePath: '/404' });
    }

    if (
      typeof ssg === 'object' &&
      Array.isArray(ssg?.experimentalExcludeRoutePaths) &&
      ssg.experimentalExcludeRoutePaths.length > 0
    ) {
      const shouldIgnoreRoutePaths: Set<string> = new Set();
      const shouldIgnoreRoutePathsRegExp: RegExp[] = [];

      for (const routePath of ssg.experimentalExcludeRoutePaths) {
        if (typeof routePath === 'string') {
          shouldIgnoreRoutePaths.add(routePath);
        } else if (routePath instanceof RegExp) {
          shouldIgnoreRoutePathsRegExp.push(routePath);
        }
      }

      const promiseList: Promise<void>[] = [];
      const csrRoutes: RouteMeta[] = [];
      const ssgRoutes: RouteMeta[] = [];
      for (const route of routes) {
        if (
          shouldIgnoreRoutePaths.has(route.routePath) ||
          shouldIgnoreRoutePathsRegExp.some(reg => reg.test(route.routePath))
        ) {
          csrRoutes.push(route);
          promiseList.push(
            renderCSRPage(
              config.head,
              route,
              htmlTemplate,
              alternateLinksByRoute,
              emitAsset,
              routeChunkAssets,
              llmsDiscovery,
            ),
          );
        } else {
          ssgRoutes.push(route);
        }
      }
      if (csrRoutes.length > 0) {
        const csrRoutePaths = csrRoutes.map(r => r.routePath);
        const MAX_DISPLAY_ROUTES = 10;
        const displayedRoutes = csrRoutePaths.slice(0, MAX_DISPLAY_ROUTES);
        const remainingCount = csrRoutePaths.length - MAX_DISPLAY_ROUTES;

        logger.info(
          `Some routes (${picocolors.yellow(csrRoutePaths.length)} total) are ignored in SSG and fallback to CSR via \`ssg.experimentalExcludeRoutePaths\`: ${picocolors.yellow(
            displayedRoutes.join(', '),
          )}${remainingCount > 0 ? picocolors.dim(` ... and ${remainingCount} more`) : ''}`,
        );

        await Promise.all(promiseList);
        routes.length = 0;
        routes.push(...ssgRoutes);
      }
    }

    if (typeof ssg === 'object' && ssg?.experimentalWorker) {
      const numberOfThreads = getNumberOfThreads(routes.length);
      logger.info(
        `Rendering pages with experimental SSG worker (${picocolors.yellow(numberOfThreads)} threads)...`,
      );
      const Tinypool = await import('tinypool').then(m => m.default);

      const pool = new Tinypool({
        filename: path.join(
          path.dirname(fileURLToPath(import.meta.url)),
          'renderPageWorker.js',
        ),
        // chunk tasks manually
        concurrentTasksPerWorker: 1,
        minThreads: numberOfThreads,
        maxThreads: numberOfThreads,
        /**
         * https://github.com/facebook/docusaurus/blob/0306d182407bb98f140cd5ec7481fa9608fe0297/packages/docusaurus/src/ssg/ssgExecutor.ts#L123
         * @license MIT
         */
        maxMemoryLimitBeforeRecycle: SSGWorkerThreadRecyclerMaxMemory(),
        isolateWorkers: false,
        workerData: {
          params: {
            htmlTemplate,
            head: config.head,
            ssrBundlePath,
            alternateLinksByRoute,
            distPath: workerOutputDistPath,
            routeChunkAssets,
            llmsDiscovery,
          },
        },
      });

      await Promise.all(
        chunk(routes, SSGWorkerThreadTaskSize()).map(
          async (routes: RouteMeta[]) => {
            const htmlList = await pool.run({ routes });
            if (workerOutputDistPath) {
              return;
            }
            for (let i = 0; i < routes.length; i++) {
              const route = routes[i];
              const html = htmlList[i];
              const fileName = routePath2HtmlFileName(route.routePath);
              emitAsset(fileName, html);
            }
          },
        ),
      );

      await pool.destroy();
    } else {
      logger.info('Rendering pages...');
      await pMap(
        routes,
        async route => {
          const html = await renderPage(
            route,
            htmlTemplate,
            config.head,
            ssrBundlePath,
            alternateLinksByRoute[route.routePath] ?? [],
            routeChunkAssets,
            llmsDiscovery,
          );

          const fileName = routePath2HtmlFileName(route.routePath);
          emitAsset(fileName, html);
        },
        {
          concurrency: SSGConcurrency(),
        },
      );
    }

    const totalTime = Date.now() - startTime;
    logger.success(`Pages rendered in ${picocolors.yellow(totalTime)} ms.`);
  } catch (e: unknown) {
    if (e instanceof Error) {
      logger.error(`Pages render error: ${e.message}`);
      logger.debug(e);
      hintSSGFailed();
    }
    throw e;
  }
}

async function renderCSRPage(
  head: UserConfig['head'],
  route: RouteMeta,
  htmlTemplate: string,
  alternateLinksByRoute: AlternateLinksByRoute,
  emitAsset: (assetName: string, content: string | Buffer) => void,
  routeChunkAssets?: RouteChunkAssetsManifest,
  llmsDiscovery?: LlmsDiscoveryOptions,
) {
  const html = await renderHtmlTemplate(
    htmlTemplate,
    head,
    route,
    '',
    alternateLinksByRoute[route.routePath] ?? [],
    routeChunkAssets,
    llmsDiscovery,
  );
  const fileName = routePath2HtmlFileName(route.routePath);
  emitAsset(fileName, html);
}

export async function renderCSRPages(
  routeService: RouteService,
  config: UserConfig,
  htmlTemplate: string,
  emitAsset: (assetName: string, content: string | Buffer) => void,
  routeChunkAssets?: RouteChunkAssetsManifest,
) {
  const routes = routeService.getRoutes();
  const alternateLinksByRoute = createAlternateLinksByRoute(routes, config);
  const llmsDiscovery = getLlmsDiscoveryOptions(routeService, config);
  if (!routeService.isExistRoute('/404')) {
    // @ts-expect-error 404 page is special
    routes.push({ routePath: '/404' });
  }

  await Promise.all(
    routes.map(route => {
      return renderCSRPage(
        config.head,
        route,
        htmlTemplate,
        alternateLinksByRoute,
        emitAsset,
        routeChunkAssets,
        llmsDiscovery,
      );
    }),
  );
}

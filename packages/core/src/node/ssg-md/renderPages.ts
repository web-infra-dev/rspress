import { logger } from '@rspress/shared/logger';
import pMap from 'p-map';
import picocolors from 'picocolors';
import { routePathToMdFilename } from '../../ssgMdPaths';
import type { RouteService } from '../route/RouteService';
import { SSGConcurrency } from '../ssg/ssgEnv';
import { renderPage } from './renderPage';

export async function renderPages(
  routeService: RouteService,
  ssrBundlePath: string,
  emitAsset: (assetName: string, content: string | Buffer) => void,
): Promise<Map<string, string>> {
  logger.info('Rendering md pages...');
  const startTime = Date.now();
  const result = new Map<string, string>();

  const routes = routeService.getRoutes();
  await pMap(
    routes,
    async route => {
      const html = await renderPage(route, ssrBundlePath);
      const fileName = routePathToMdFilename(route.routePath);
      emitAsset(fileName, html);
      result.set(route.routePath, html);
    },
    {
      concurrency: SSGConcurrency(),
    },
  );
  const totalTime = Date.now() - startTime;
  logger.success(`Markdown rendered in ${picocolors.yellow(totalTime)} ms.`);
  return result;
}

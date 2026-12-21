import { describe, expect, it } from '@rstest/core';
import type { RouteMeta, UserConfig } from '@rspress/shared';
import type { RouteService } from '../../route/RouteService';
import { emitLlmsTxt } from './emitLlmsTxt';

function createMockRouteService(routePaths: string[]): RouteService {
  const routes: RouteMeta[] = routePaths.map(routePath => ({
    routePath,
    pureRoutePath: routePath,
    absolutePath: `/docs${routePath}.md`,
    relativePath: `${routePath.slice(1)}.md`,
    pageName: routePath,
    lang: '',
    version: '',
  }));
  const routePages = new Map(
    routes.map(routeMeta => [
      routeMeta.routePath,
      {
        routeMeta,
        pageIndexInfo: {
          title: `Title ${routeMeta.routePath}`,
          description: '',
        },
      },
    ]),
  );

  return {
    getDefaultLang: () => '',
    getLangs: () => [],
    getDefaultVersion: () => '',
    getVersions: () => [],
    getRoutes: () => routes,
    getRoutePageByRoutePath: (routePath: string) => routePages.get(routePath),
  } as unknown as RouteService;
}

describe('emitLlmsTxt', () => {
  it('orders routes by sidebar across .html, /index, case-insensitive, dynamic, and unmatched paths', async () => {
    const routeService = createMockRouteService([
      '/guide/unmatched',
      '/guide/items/42',
      '/guide/Advanced',
      '/guide/start',
      '/guide/',
    ]);
    const config: UserConfig = {
      title: 'Test Site',
      themeConfig: {
        nav: [{ text: 'Guide', link: '/guide/' }],
        sidebar: {
          '/guide/': [
            { text: 'Intro', link: '/guide/index.html' },
            { text: 'Start', link: '/guide/start.html' },
            { text: 'Advanced', link: '/guide/advanced' },
            { text: 'Dynamic', link: '/guide/items/:id' },
          ],
        },
      },
    };
    const assets = new Map<string, string>();
    const mdContents = new Map(
      routeService.getRoutes().map(r => [r.routePath, `# ${r.routePath}`]),
    );

    await emitLlmsTxt(
      config,
      routeService,
      (name, content) => assets.set(name, String(content)),
      mdContents,
    );

    const llmsTxt = assets.get('llms.txt')!;
    const linkOrder = Array.from(llmsTxt.matchAll(/\(\/guide\/[^)]+\)/g)).map(
      m => m[0],
    );
    expect(linkOrder).toEqual([
      '(/guide/index.md)',
      '(/guide/start.md)',
      '(/guide/Advanced.md)',
      '(/guide/items/42.md)',
      '(/guide/unmatched.md)',
    ]);
  });
});

import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { pageData } from './hooks/usePages';
import { siteData } from './hooks/useSite';
import { initPageData } from './initPageData';
import { pathnameToRouteService } from './route';

rs.mock('./hooks/useSite', () => ({
  siteData: {
    base: '/',
    lang: '',
    locales: [],
    multiVersion: { default: 'v1', versions: ['v1', 'v2'] },
  },
}));
rs.mock('./hooks/usePages', () => ({ pageData: { pages: [] } }));
rs.mock('./route', () => ({ pathnameToRouteService: rs.fn(() => undefined) }));

afterEach(() => {
  pageData.pages = [];
  rs.mocked(pathnameToRouteService).mockReset();
  rs.mocked(pathnameToRouteService).mockReturnValue(undefined);
});

describe('missing page context', () => {
  it('detects the target version even when lang is empty', async () => {
    expect(await initPageData('/v2/missing')).toMatchObject({
      pageType: '404',
      version: 'v2',
      lang: '',
    });
    expect(await initPageData('/missing')).toMatchObject({ version: 'v1' });
  });

  it('derives both version and language from the target path', async () => {
    siteData.lang = 'en';
    siteData.locales = [
      { lang: 'en', label: 'English' },
      { lang: 'zh', label: '中文' },
    ];
    try {
      expect(await initPageData('/v2/zh/missing')).toMatchObject({
        pageType: '404',
        version: 'v2',
        lang: 'zh',
      });
    } finally {
      siteData.lang = '';
      siteData.locales = [];
    }
  });
});

describe('matched page lookup', () => {
  it('resolves page metadata case-insensitively and invalidates when pages update', async () => {
    pageData.pages = [
      {
        routePath: '/guide/Intro/',
        lang: 'en',
        version: 'v1',
        title: 'Intro',
        toc: [],
        frontmatter: {},
      },
    ];
    const mockPreload = async () => ({
      default: Object.assign(() => null, {
        __RSPRESS_PAGE_META: {
          [encodeURIComponent('guide/intro.mdx')]: {
            title: 'Intro Title',
            headingTitle: 'Intro Title',
            toc: [],
            frontmatter: {},
          },
        },
      }),
    });
    rs.mocked(pathnameToRouteService).mockReturnValue({
      path: '/guide/intro',
      filePath: 'guide/intro.mdx',
      preload: mockPreload,
      lang: 'en',
      element: null as any,
    });

    expect(await initPageData('/guide/intro')).toMatchObject({
      routePath: '/guide/Intro/',
      title: 'Intro Title',
      lang: 'en',
      version: 'v1',
    });

    // Updating pages invalidates the cached lookup map
    pageData.pages = [
      {
        ...pageData.pages[0],
        version: 'v2',
      },
    ];
    expect(await initPageData('/guide/intro')).toMatchObject({
      routePath: '/guide/Intro/',
      version: 'v2',
    });
  });
});

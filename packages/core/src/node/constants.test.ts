// cspell:ignore Googlebot
import type { RouteMeta } from '@rspress/shared';
import { describe, expect, test } from '@rstest/core';
import {
  getInlineLocaleRedirectScript,
  getInlineThemeScript,
  importStatementRegex,
} from './constants';
import { renderLocalePage } from './localeRedirect';

const runThemeScript = (
  darkMode: Parameters<typeof getInlineThemeScript>[0],
  options: { saved?: string | null; prefersDark?: boolean } = {},
) => {
  const classNames = new Set<string>();
  const documentElement = {
    classList: {
      toggle: (className: string, force: boolean) => {
        if (force) {
          classNames.add(className);
        } else {
          classNames.delete(className);
        }
      },
    },
    style: {} as { colorScheme?: string },
  };

  Function(
    'localStorage',
    'window',
    'document',
    getInlineThemeScript(darkMode),
  )(
    {
      getItem: () => options.saved ?? null,
    },
    {
      matchMedia: () => ({ matches: options.prefersDark ?? false }),
    },
    { documentElement },
  );

  return {
    isDark: classNames.has('rp-dark'),
    colorScheme: documentElement.style.colorScheme,
  };
};

describe('getInlineThemeScript', () => {
  test('follows the system preference by default', () => {
    expect(runThemeScript(undefined, { prefersDark: true })).toEqual({
      isDark: true,
      colorScheme: 'dark',
    });

    expect(runThemeScript(undefined, { prefersDark: false })).toEqual({
      isDark: false,
      colorScheme: 'light',
    });
  });

  test('supports explicit default dark mode', () => {
    expect(runThemeScript('dark')).toEqual({
      isDark: true,
      colorScheme: 'dark',
    });
  });

  test('supports auto mode', () => {
    expect(runThemeScript('auto', { prefersDark: true })).toEqual({
      isDark: true,
      colorScheme: 'dark',
    });
  });

  test('allows local storage to override switchable defaults', () => {
    expect(runThemeScript('dark', { saved: 'light' })).toEqual({
      isDark: false,
      colorScheme: 'light',
    });
  });

  test('ignores local storage for force modes', () => {
    expect(runThemeScript('force-dark', { saved: 'light' })).toEqual({
      isDark: true,
      colorScheme: 'dark',
    });

    expect(
      runThemeScript('force-auto', { saved: 'dark', prefersDark: false }),
    ).toEqual({
      isDark: false,
      colorScheme: 'light',
    });
  });
});

const runLocaleRedirectScript = (
  config: Parameters<typeof getInlineLocaleRedirectScript>[0],
  options: {
    language: string;
    languages?: string[];
    pathname: string;
    search?: string;
    hash?: string;
    userAgent?: string;
    storage?: Map<string, string>;
    blocked?: boolean;
    current?: string;
    links?: Record<string, string>;
    devRoutes?: RouteMeta[];
  },
) => {
  let redirectedTo: string | undefined;
  const storage = options.storage ?? new Map<string, string>();
  const script = options.devRoutes
    ? getInlineLocaleRedirectScript(config, options.devRoutes)
    : renderLocalePage(
        getInlineLocaleRedirectScript(config),
        options.current ?? 'zh',
        Object.entries(options.links ?? {}).map(([hrefLang, href]) => ({
          hrefLang,
          href,
        })),
      );

  const win: Record<string, unknown> = {
    navigator: {
      language: options.language,
      ...(options.languages ? { languages: options.languages } : {}),
      userAgent: options.userAgent ?? 'browser',
    },
    location: {
      pathname: options.pathname,
      search: options.search ?? '',
      hash: options.hash ?? '',
      replace: (url: string) => {
        redirectedTo = url;
      },
    },
  };

  Function(
    'window',
    'localStorage',
    script,
  )(win, {
    getItem: (key: string) => {
      if (options.blocked) throw new Error('Storage unavailable');
      return storage.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (options.blocked) throw new Error('Storage unavailable');
      storage.set(key, value);
    },
  });

  return { redirectedTo, storage };
};

describe('getInlineLocaleRedirectScript', () => {
  const config = {
    lang: 'zh',
    locales: [
      { lang: 'zh', label: '中文' },
      { lang: 'en', label: 'English' },
      { lang: 'fr', label: 'Français' },
    ],
  };

  test('matches the browser without treating a visit as a lasting preference', () => {
    const storage = new Map([['rspress-visited', '1']]);
    const { redirectedTo } = runLocaleRedirectScript(config, {
      language: 'en-US',
      pathname: '/',
      storage,
      links: { en: '/en/' },
      search: '?from=home',
      hash: '#start',
    });
    expect(redirectedTo).toBe('/en/?from=home#start');
    expect(storage.get('rspress-locale:/')).toBeUndefined();
  });

  test('uses the same-version translation and only reads the preference for this base', () => {
    const storage = new Map([
      ['rspress-locale:/', 'fr'],
      ['rspress-locale:/docs/', 'zh'],
    ]);
    const result = runLocaleRedirectScript(
      { ...config, base: '/docs/' },
      {
        language: 'en-US',
        pathname: '/docs/v1/en/guide',
        current: 'en',
        storage,
        links: { zh: '/docs/v1/guide' },
        hash: '#start',
      },
    );
    expect(result.redirectedTo).toBe('/docs/v1/guide#start');
  });

  test('keeps the requested page when saved and browser languages are unsupported', () => {
    const storage = new Map([['rspress-locale:/', 'removed']]);
    const result = runLocaleRedirectScript(config, {
      language: 'nl-NL',
      pathname: '/en/guide',
      current: 'en',
      links: { zh: '/guide' },
      storage,
    });
    expect(result.redirectedTo).toBeUndefined();
  });

  test('matches secondary navigator.languages and regional configured locales', () => {
    expect(
      runLocaleRedirectScript(config, {
        language: 'de-DE',
        languages: ['de-DE', 'en-GB'],
        pathname: '/guide',
        current: 'zh',
        links: { en: '/en/guide' },
      }).redirectedTo,
    ).toBe('/en/guide');

    expect(
      runLocaleRedirectScript(
        {
          lang: 'en',
          locales: [
            { lang: 'en', label: 'English' },
            { lang: 'zh_CN', label: '简体中文' },
          ],
        },
        {
          language: 'zh-Hans-CN',
          pathname: '/guide',
          current: 'en',
          links: { 'zh-CN': '/zh_CN/guide' },
        },
      ).redirectedTo,
    ).toBe('/zh_CN/guide');

    const chineseRegionConfig = {
      lang: 'en',
      locales: [
        { lang: 'en', label: 'English' },
        { lang: 'zh-CN', label: '简体中文' },
        { lang: 'zh-TW', label: '繁體中文' },
      ],
    };

    // Scripted tag matches language-region before primary-language fallback.
    expect(
      runLocaleRedirectScript(chineseRegionConfig, {
        language: 'zh-Hant-TW',
        languages: ['zh-Hant-TW', 'en-US'],
        pathname: '/guide',
        current: 'en',
        links: { 'zh-CN': '/zh-CN/guide', 'zh-TW': '/zh-TW/guide' },
      }).redirectedTo,
    ).toBe('/zh-TW/guide');

    // Scripted tag matches zh-TW before falling back to bare zh.
    expect(
      runLocaleRedirectScript(
        {
          lang: 'en',
          locales: [
            { lang: 'en', label: 'English' },
            { lang: 'zh', label: '简体中文' },
            { lang: 'zh-TW', label: '繁體中文' },
          ],
        },
        {
          language: 'zh-Hant-TW',
          languages: ['zh-Hant-TW', 'en-US'],
          pathname: '/guide',
          current: 'en',
          links: { zh: '/zh/guide', 'zh-TW': '/zh-TW/guide' },
        },
      ).redirectedTo,
    ).toBe('/zh-TW/guide');

    // Same-primary exact match later in navigator.languages beats bare zh fallback.
    expect(
      runLocaleRedirectScript(
        {
          lang: 'en',
          locales: [
            { lang: 'en', label: 'English' },
            { lang: 'zh', label: '简体中文' },
            { lang: 'zh-TW', label: '繁體中文' },
          ],
        },
        {
          language: 'zh-Hant-HK',
          languages: ['zh-Hant-HK', 'zh-TW', 'en-US'],
          pathname: '/guide',
          current: 'en',
          links: { zh: '/zh/guide', 'zh-TW': '/zh-TW/guide' },
        },
      ).redirectedTo,
    ).toBe('/zh-TW/guide');

    // Primary fallback prefers bare primary locale over an earlier regional variant.
    expect(
      runLocaleRedirectScript(
        {
          lang: 'en',
          locales: [
            { lang: 'en', label: 'English' },
            { lang: 'zh-TW', label: '繁體中文' },
            { lang: 'zh', label: '简体中文' },
          ],
        },
        {
          language: 'zh-Hans-CN',
          languages: ['zh-Hans-CN', 'en-US'],
          pathname: '/guide',
          current: 'en',
          links: { zh: '/zh/guide', 'zh-TW': '/zh-TW/guide' },
        },
      ).redirectedTo,
    ).toBe('/zh/guide');

    // Same-primary exact match later in navigator.languages beats primary fallback.
    expect(
      runLocaleRedirectScript(chineseRegionConfig, {
        language: 'zh-Hant-HK',
        languages: ['zh-hant-hk', 'zh-TW', 'en-US'],
        pathname: '/guide',
        current: 'en',
        links: { 'zh-CN': '/zh-CN/guide', 'zh-TW': '/zh-TW/guide' },
      }).redirectedTo,
    ).toBe('/zh-TW/guide');

    // Primary language preference still wins over a different secondary language.
    expect(
      runLocaleRedirectScript(
        {
          lang: 'fr-FR',
          locales: [
            { lang: 'fr-FR', label: 'Français' },
            { lang: 'en-US', label: 'English' },
          ],
        },
        {
          language: 'en-GB',
          languages: ['en-GB', 'fr-FR'],
          pathname: '/guide',
          current: 'fr-FR',
          links: { 'en-US': '/en-US/guide' },
        },
      ).redirectedTo,
    ).toBe('/en-US/guide');
  });

  test('normalizes unnormalized base and handles case-insensitive and malformed dev paths', () => {
    const devRoutes: RouteMeta[] = [
      {
        routePath: '/guide/install',
        pureRoutePath: '/guide/install',
        lang: 'zh',
        version: '',
        absolutePath: '/zh/guide/install.md',
        relativePath: 'zh/guide/install.md',
        pageName: 'zh-install',
      },
      {
        routePath: '/en/guide/install',
        pureRoutePath: '/guide/install',
        lang: 'en',
        version: '',
        absolutePath: '/en/guide/install.md',
        relativePath: 'en/guide/install.md',
        pageName: 'en-install',
      },
    ];

    const caseResult = runLocaleRedirectScript(
      { ...config, base: 'docs/' },
      {
        language: 'zh-CN',
        pathname: '/docs/EN/Guide/Install',
        devRoutes,
      },
    );
    expect(caseResult.redirectedTo).toBe('/docs/guide/install.html');

    const malformed = runLocaleRedirectScript(
      { ...config, base: '/docs/' },
      {
        language: 'zh-CN',
        pathname: '/docs/100%',
        devRoutes,
      },
    );
    expect(malformed.redirectedTo).toBeUndefined();
  });

  test('keeps untranslated and already matched pages without saving a preference', () => {
    const missing = runLocaleRedirectScript(config, {
      language: 'en-US',
      pathname: '/guide/quick-start',
      current: 'zh',
      links: {},
    });
    expect(missing.redirectedTo).toBeUndefined();
    expect(missing.storage.size).toBe(0);

    const matched = runLocaleRedirectScript(config, {
      language: 'en-US',
      pathname: '/en/',
      current: 'en',
      links: { zh: '/' },
    });
    expect(matched.redirectedTo).toBeUndefined();
    expect(matched.storage.size).toBe(0);
  });

  test('omits the current language from alternate page data', () => {
    const rendered = renderLocalePage(
      getInlineLocaleRedirectScript(config),
      'zh',
      [
        { hrefLang: 'zh', href: 'https://example.com/' },
        { hrefLang: 'en', href: 'https://example.com/en/' },
      ],
    );
    expect(rendered).toContain('p = ["zh",{"en":"/en/"}]');
  });

  test('does not redirect to a missing homepage or depend on storage access', () => {
    const options = { language: 'en-US', pathname: '/' };
    expect(
      runLocaleRedirectScript(config, options).redirectedTo,
    ).toBeUndefined();
    expect(
      runLocaleRedirectScript(config, {
        ...options,
        links: { en: '/en/' },
        blocked: true,
      }).redirectedTo,
    ).toBe('/en/');
    const bot = runLocaleRedirectScript(config, {
      ...options,
      userAgent: 'Googlebot',
    });
    expect(bot.redirectedTo).toBeUndefined();
    expect(bot.storage).toEqual(new Map());
  });

  test('preserves only-default-lang behavior', () => {
    const onlyDefaultLangConfig = {
      ...config,
      route: { localeRedirect: 'only-default-lang' as const },
    };

    expect(
      runLocaleRedirectScript(onlyDefaultLangConfig, {
        language: 'en-US',
        pathname: '/guide/',
        storage: new Map([['rspress-visited', '1']]),
      }).redirectedTo,
    ).toBeUndefined();

    expect(
      runLocaleRedirectScript(onlyDefaultLangConfig, {
        language: 'en-US',
        pathname: '/guide/',
      }).redirectedTo,
    ).toBe('/en/guide/');

    expect(
      runLocaleRedirectScript(onlyDefaultLangConfig, {
        language: 'en-US',
        pathname: '/fr/guide/',
      }).redirectedTo,
    ).toBeUndefined();
  });

  test('supports the legacy theme config with route config taking precedence', () => {
    expect(
      getInlineLocaleRedirectScript({
        ...config,
        themeConfig: { localeRedirect: 'never' },
      }),
    ).toBe('');

    expect(
      getInlineLocaleRedirectScript({
        ...config,
        route: { localeRedirect: 'auto' },
        themeConfig: { localeRedirect: 'never' },
      }),
    ).not.toBe('');
  });

  test('generates mode-specific runtime code', () => {
    const autoScript = getInlineLocaleRedirectScript(config);
    const onlyDefaultLangScript = getInlineLocaleRedirectScript({
      ...config,
      route: { localeRedirect: 'only-default-lang' },
    });
    const versionedBaseScript = getInlineLocaleRedirectScript({
      ...config,
      route: { localeRedirect: 'only-default-lang' },
      base: '/docs/',
      multiVersion: { default: 'v2', versions: ['v1', 'v2'] },
    });

    expect(autoScript).not.toContain('window.location.replace(');
    expect(autoScript).toContain("window.location['replace'](");
    expect(autoScript).not.toContain('rspress-visited');
    expect(autoScript).not.toContain('spec');
    expect(
      getInlineLocaleRedirectScript({
        lang: 'en',
        locales: [
          { lang: 'en', label: 'English' },
          { lang: 'zh-TW', label: '繁體中文' },
        ],
      }),
    ).toContain('spec');
    expect(onlyDefaultLangScript).toMatchInlineSnapshot(
      `"{;var defaultLang = "zh", langs = ["zh","en","fr"];if (!/bot|spider|crawl|lighthouse/i.test(window.navigator.userAgent)) {;var firstVisitKey = 'rspress-visited', visited = localStorage.getItem(firstVisitKey);if (!visited) {;localStorage.setItem(firstVisitKey, '1');var targetLang = window.navigator.language.split('-')[0], { pathname, search } = window.location, pathSegments = pathname.split('/').filter(Boolean), currentLang = langs.includes(pathSegments[0]) ? pathSegments[0] : defaultLang;if (currentLang === defaultLang && langs.includes(targetLang) && targetLang !== defaultLang) {;var newPathSegments = pathSegments.slice();newPathSegments.splice(0, 0, targetLang);;var newPathname = '/' + newPathSegments.join('/'), trailingSlash = newPathname !== '/' && pathname.endsWith('/') ? '/' : '';window.location['replace'](newPathname + trailingSlash + search);};};};}"`,
    );
    expect(versionedBaseScript).toMatchInlineSnapshot(
      `"{;var defaultLang = "zh", langs = ["zh","en","fr"];if (!/bot|spider|crawl|lighthouse/i.test(window.navigator.userAgent)) {;var firstVisitKey = 'rspress-visited', visited = localStorage.getItem(firstVisitKey);if (!visited) {;localStorage.setItem(firstVisitKey, '1');var targetLang = window.navigator.language.split('-')[0], { pathname, search } = window.location, base = "/docs", cleanPathname = pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname, pathSegments = cleanPathname.split('/').filter(Boolean), versions = ["v1","v2"], langIndex = versions.includes(pathSegments[0]) ? 1 : 0, currentLang = langs.includes(pathSegments[langIndex]) ? pathSegments[langIndex] : defaultLang;if (currentLang === defaultLang && langs.includes(targetLang) && targetLang !== defaultLang) {;var newPathSegments = pathSegments.slice();newPathSegments.splice(langIndex, 0, targetLang);;var newPathname = '/' + newPathSegments.join('/'), trailingSlash = newPathname !== '/' && cleanPathname.endsWith('/') ? '/' : '';window.location['replace'](base + newPathname + trailingSlash + search);};};};}"`,
    );
  });

  test('does not inject redirect code when disabled or not configured', () => {
    expect(
      getInlineLocaleRedirectScript({
        ...config,
        route: { localeRedirect: 'never' },
      }),
    ).toBe('');
    expect(getInlineLocaleRedirectScript({ locales: config.locales })).toBe('');
    expect(
      getInlineLocaleRedirectScript({
        lang: 'zh',
        locales: [{ lang: 'zh', label: '中文' }],
      }),
    ).toBe('');
  });
});

describe('importStatementRegex', () => {
  test('matches import statements', () => {
    const content = `import A from "./a.mdx";\nimport { b } from './b';\nimport * as c from "c"`;
    expect(content.replace(importStatementRegex, '')).toBe('\n\n');
  });

  test('scans a long run of spaces after "import" in linear time', () => {
    const content = `import ${' '.repeat(4000)}x`;
    const start = performance.now();
    expect(content.replace(importStatementRegex, '')).toBe(content);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

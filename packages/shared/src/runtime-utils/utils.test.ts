import { describe, expect, test } from '@rstest/core';
import {
  getLocaleStorageKey,
  isExternalUrl,
  normalizeHref,
  normalizePosixPath,
  parseUrl,
  removeBase,
  replaceLang,
  replaceVersion,
  withBase,
  withSiteOrigin,
  withoutLang,
} from './utils';

describe('shared runtime utils', () => {
  test('withoutLang', () => {
    const langs = ['zh', 'en'];
    expect(withoutLang('/zh/guide/', langs)).toBe('/guide/');
    expect(withoutLang('/zh', langs)).toBe('/');

    // paths that only share a prefix with a lang are not localized
    expect(withoutLang('/entry/', langs)).toBe('/entry/');
    expect(withoutLang('/english/guide', langs)).toBe('/english/guide');

    // a lang that is a prefix of another lang
    expect(withoutLang('/zh-Hans/guide/', ['zh', 'zh-Hans'])).toBe('/guide/');
  });

  test('withBase', () => {
    expect(withBase('/guide/', '/zh/')).toBe('/zh/guide/');
    expect(withBase('/guide/', '/')).toBe('/guide/');
    expect(withBase('/guide/', '')).toBe('/guide/');
    expect(withBase('/', '/')).toBe('/');
    expect(withBase('/base/', '/base/')).toBe('/base/');
    expect(withBase('/base', '/base/')).toBe('/base/');

    // multiple withBase
    const base = '/my-base/';
    const firstResult = withBase('/guide/', base);
    expect(firstResult).toBe('/my-base/guide/');
    const secondResult = withBase(firstResult, base);
    expect(secondResult).toBe('/my-base/guide/');

    // url that only shares a prefix with the base
    expect(withBase('/docsify/', '/docs/')).toBe('/docs/docsify/');
  });

  test('withSiteOrigin', () => {
    expect(withSiteOrigin('/guide/index.md', 'https://example.com')).toBe(
      'https://example.com/guide/index.md',
    );
    expect(withSiteOrigin('/base/guide/index.md', 'https://example.com/')).toBe(
      'https://example.com/base/guide/index.md',
    );
    expect(withSiteOrigin('/foo:bar/index.md', 'https://example.com')).toBe(
      'https://example.com/foo:bar/index.md',
    );
    expect(withSiteOrigin('/', 'https://example.com')).toBe(
      'https://example.com/',
    );
    expect(withSiteOrigin('https://example.com/guide/index.md', '/base/')).toBe(
      'https://example.com/guide/index.md',
    );
    expect(withSiteOrigin('/guide/index.md')).toBe('/guide/index.md');
  });

  test('removeBase', () => {
    expect(removeBase('/zh/guide/', '/zh/')).toBe('/guide/');
    expect(removeBase('/guide/', '/')).toBe('/guide/');
    expect(removeBase('/guide/', '')).toBe('/guide/');
    expect(removeBase('/', '/')).toBe('/');
    expect(removeBase('/base/', '/base/')).toBe('/');
    expect(removeBase('/base', '/base/')).toBe('/');

    // multiple removeBase
    const base = '/my-base/';
    const firstResult = removeBase('/my-base/guide/', base);
    expect(firstResult).toBe('/guide/');
    const secondResult = removeBase(firstResult, base);
    expect(secondResult).toBe('/guide/');

    // url that only shares a prefix with the base
    expect(removeBase('/docsify/', '/docs/')).toBe('/docsify/');

    // regexp metacharacters in the base are matched literally
    expect(removeBase('/c++/guide/', '/c++/')).toBe('/guide/');
    expect(removeBase('/docs(v2)/guide/', '/docs(v2)')).toBe('/guide/');
    expect(removeBase('/v1X0/guide/', '/v1.0/')).toBe('/v1X0/guide/');
  });

  test('normalizePosix', () => {
    expect(normalizePosixPath('/guide\\\\start')).toBe('/guide/start');
    expect(normalizePosixPath('/guide//start')).toBe('/guide/start');
    expect(normalizePosixPath('/usr/local/../bin')).toBe('/usr/bin');
    expect(normalizePosixPath('/usr/local/./bin')).toBe('/usr/local/bin');
    expect(normalizePosixPath('/usr/./local/../../bin')).toBe('/bin');
    expect(normalizePosixPath('/')).toBe('/');
    expect(normalizePosixPath('')).toBe('');
  });

  test('normalizes locale preference storage keys for each base path', () => {
    expect(getLocaleStorageKey()).toBe('rspress-locale:/');
    expect(getLocaleStorageKey('/')).toBe('rspress-locale:/');
    expect(getLocaleStorageKey('docs/')).toBe('rspress-locale:/docs/');
    expect(getLocaleStorageKey('/docs')).toBe('rspress-locale:/docs/');
    expect(getLocaleStorageKey('/docs//v2/../guide/')).toBe(
      'rspress-locale:/docs/guide/',
    );
  });

  test('normalizeHref', () => {
    expect(normalizeHref()).toEqual('/');
    expect(normalizeHref('/guide/')).toBe('/guide/index.html');
    expect(normalizeHref('/guide')).toBe('/guide.html');
    expect(normalizeHref('/guide/index.html')).toBe('/guide/index.html');
    expect(normalizeHref('/guide/index')).toBe('/guide/index.html');
    expect(normalizeHref('https://example.com/foo')).toBe(
      'https://example.com/foo',
    );
    expect(normalizeHref('mailto:bluth@example.com')).toBe(
      'mailto:bluth@example.com',
    );
    expect(normalizeHref('tel:123456789')).toBe('tel:123456789');
    expect(normalizeHref('vscode://file/foo/bar.md')).toBe(
      'vscode://file/foo/bar.md',
    );
    expect(normalizeHref('/guide', true)).toBe('/guide');
    expect(normalizeHref('/guide/', true)).toBe('/guide/');
    expect(normalizeHref('/guide.html', true)).toBe('/guide');
    expect(normalizeHref('/guide/index', true)).toBe('/guide/');
    expect(normalizeHref('/guide/index.html', true)).toBe('/guide/');
    expect(normalizeHref('/guide/version-0.1')).toBe('/guide/version-0.1.html');
    expect(normalizeHref('/guide/version-0.1.html')).toBe(
      '/guide/version-0.1.html',
    );
    expect(normalizeHref('/guide/version-0.1/')).toBe(
      '/guide/version-0.1/index.html',
    );
    expect(normalizeHref('/guide/version-0.1/', true)).toBe(
      '/guide/version-0.1/',
    );
  });

  test('normalizeHref preserves a query inside a parameter value', () => {
    expect(normalizeHref('/guide?next=/search?q=api#examples')).toBe(
      '/guide.html?next=/search?q=api#examples',
    );
  });

  test('normalizeHref decodes only the path of an internal link', () => {
    const suffix = '?topic=C%2B%2B%20%26%20Rust&next=docs%2F1%23api#part%201';
    expect(normalizeHref(`/user%20guide${suffix}`)).toBe(
      `/user guide.html${suffix}`,
    );
    expect(normalizeHref(`/guide.html${suffix}`, true)).toBe(`/guide${suffix}`);
  });

  test('normalizeHref keeps encoded delimiters in the path', () => {
    expect(normalizeHref('/FAQ%231')).toBe('/FAQ%231.html');
    expect(normalizeHref('/what%3F1.html', true)).toBe('/what%3F1');
  });

  test('isExternalUrl', () => {
    expect(isExternalUrl('https://example.com/foo')).toBe(true);
    expect(isExternalUrl('mailto:bluth@example.com')).toBe(true);
    expect(isExternalUrl('tel:123456789')).toBe(true);
    expect(isExternalUrl('vscode://file/foo/bar.md')).toBe(true);
    expect(isExternalUrl('jetbrains://idea/navigate/reference')).toBe(true);
    expect(isExternalUrl('/guide')).toBe(false);
    expect(isExternalUrl('./guide')).toBe(false);
    expect(isExternalUrl('//example.com/foo')).toBe(false);
    expect(isExternalUrl('file:///Users/test/docs/index.md')).toBe(false);
    expect(isExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isExternalUrl('data:text/plain,hello')).toBe(false);
  });

  describe('replaceLang', () => {
    test('should correctly replace language in the URL', () => {
      const rawUrl = '/v1/index.html';
      const lang = {
        current: 'zh',
        target: 'en',
        default: 'zh',
      };
      const version = {
        current: 'v1',
        default: 'v2',
      };
      const base = '';

      const result = replaceLang(rawUrl, lang, version, base);

      expect(result).toEqual('/v1/en/index.html');
    });

    test('should correctly handle when no version is provided', () => {
      const rawUrl = '/zh/index.html';
      const lang = {
        current: 'zh',
        target: 'en',
        default: 'en',
      };
      const version = {
        current: 'v1',
        default: 'v1',
      };
      const base = '';

      const result = replaceLang(rawUrl, lang, version, base);

      expect(result).toEqual('/index.html');
    });

    test('should correctly handle the url that ends with a slash', () => {
      const rawUrl = '/zh/';
      const lang = {
        current: 'zh',
        target: 'en',
        default: 'en',
      };
      const version = {
        current: 'v1',
        default: 'v1',
      };
      const base = '';

      const result = replaceLang(rawUrl, lang, version, base);

      expect(result).toEqual('/index.html');
    });
  });

  describe('replaceVersion', () => {
    test('should correctly replace version in the URL', () => {
      const rawUrl = '/index.html';
      const version = {
        current: 'v1',
        target: 'v2',
        default: 'v1',
      };
      const expected = '/v2/index.html';

      expect(replaceVersion(rawUrl, version, '')).toBe(expected);
    });

    test('should correctly to the default version', () => {
      const rawUrl = '/v2/index.html';
      const version = {
        current: 'v2',
        target: 'v1',
        default: 'v1',
      };
      const expected = '/index.html';

      expect(replaceVersion(rawUrl, version, '')).toBe(expected);
    });
  });

  test('parseUrl', () => {
    expect(parseUrl('/guide?next=/search?q=api#section#part')).toEqual({
      url: '/guide',
      search: 'next=/search?q=api',
      hash: 'section#part',
    });
    expect(parseUrl('/guide#section?tab=api')).toEqual({
      url: '/guide',
      search: '',
      hash: 'section?tab=api',
    });
    expect(parseUrl('/guide/')).toEqual({
      url: '/guide/',
      search: '',
      hash: '',
    });
    expect(parseUrl('/guide/?a=1')).toEqual({
      url: '/guide/',
      search: 'a=1',
      hash: '',
    });
    expect(parseUrl('/guide/#a=1')).toEqual({
      url: '/guide/',
      search: '',
      hash: 'a=1',
    });
    expect(parseUrl('/guide/?a=1#b=2')).toEqual({
      url: '/guide/',
      search: 'a=1',
      hash: 'b=2',
    });
  });
});

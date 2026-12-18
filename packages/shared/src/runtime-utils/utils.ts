export const QUERY_REGEXP = /\?.*$/s;
export const HASH_REGEXP = /#.*$/s;
export const MDX_OR_MD_REGEXP = /\.mdx?$/;
export const SEARCH_INDEX_NAME = 'search_index';
export const RSPRESS_TEMP_DIR = '.rspress';

// TODO: these utils should be divided into node and runtime
export const isProduction = () => process.env.NODE_ENV === 'production';

export const isDebugMode = () => {
  if (!process.env.DEBUG) {
    return false;
  }
  const values = process.env.DEBUG?.toLocaleLowerCase().split(',') ?? [];
  return ['rsbuild', 'builder', '*'].some(key => values.includes(key));
};

export const isDevDebugMode = () => process.env.DEBUG === 'rspress-dev';

export const cleanUrl = (url: string): string =>
  url.replace(HASH_REGEXP, '').replace(QUERY_REGEXP, '');

export function slash(str: string) {
  return str.replace(/\\/g, '/');
}

export function removeHash(str: string) {
  return str.replace(/#.*$/, '');
}

export function normalizePosixPath(id: string): string {
  const path = slash(id);
  const isAbsolutePath = path.startsWith('/');
  const parts = path.split('/');

  const normalizedParts = [];
  for (const part of parts) {
    if (part === '.' || part === '') {
      // Ignore "." and empty parts
    } else if (part === '..') {
      // Go up one level for ".." part
      if (
        normalizedParts.length > 0 &&
        normalizedParts[normalizedParts.length - 1] !== '..'
      ) {
        normalizedParts.pop();
      } else if (isAbsolutePath) {
        // Preserve leading ".." in absolute paths
        normalizedParts.push('..');
      }
    } else {
      // Add other parts
      normalizedParts.push(part);
    }
  }

  let normalizedPath = normalizedParts.join('/');
  if (isAbsolutePath) {
    normalizedPath = `/${normalizedPath}`;
  }

  return normalizedPath;
}

export const inBrowser = () => !import.meta.env.SSR;

export function addLeadingSlash(url: string) {
  return url.charAt(0) === '/' || isExternalUrl(url) ? url : `/${url}`;
}

export function removeLeadingSlash(url: string) {
  return url.charAt(0) === '/' ? url.slice(1) : url;
}

export function addTrailingSlash(url: string) {
  return url.charAt(url.length - 1) === '/' ? url : `${url}/`;
}

export function removeTrailingSlash(url: string) {
  return url.charAt(url.length - 1) === '/' ? url.slice(0, -1) : url;
}

export function getLocaleStorageKey(base = '/'): string {
  const normalizedBase = addTrailingSlash(
    addLeadingSlash(normalizePosixPath(base)),
  );
  return `rspress-locale:${normalizedBase}`;
}

const EXTERNAL_URL_SCHEME_REGEXP = /^[a-zA-Z][a-zA-Z\d+\-.]*:/;
const UNSAFE_EXTERNAL_URL_SCHEME_REGEXP = /^(?:javascript|data|file):/i;

export function isExternalUrl(url = '') {
  return (
    EXTERNAL_URL_SCHEME_REGEXP.test(url) &&
    !UNSAFE_EXTERNAL_URL_SCHEME_REGEXP.test(url)
  );
}

export function isDataUrl(url = '') {
  return /^\s*data:/i.test(url);
}

export function replaceLang(
  rawUrl: string,
  lang: {
    current: string;
    target: string;
    default: string;
  },
  version: {
    current: string;
    default: string;
  },
  base = '',
  cleanUrls = false,
  isPageNotFound = false,
) {
  let url = removeBase(rawUrl, base);
  // rspress.rs/builder + switch to en -> rspress.rs/builder/en/index.html
  if (!url || isPageNotFound) {
    url = cleanUrls ? '/index' : '/index.html';
  }

  if (url.endsWith('/')) {
    url += cleanUrls ? '/index' : '/index.html';
  }

  let versionPart = '';
  let langPart = '';

  const parts = url.split('/').filter(Boolean);

  if (version.current && version.current !== version.default) {
    versionPart = parts.shift() || '';
  }

  // Should we remove the lang part?
  // The answer is as follows:
  if (lang.target !== lang.default) {
    langPart = lang.target;
    if (lang.current !== lang.default) {
      parts.shift();
    }
  } else {
    parts.shift();
  }

  let purePathPart = parts.join('/') || '';

  if ((versionPart || langPart) && !purePathPart) {
    purePathPart = cleanUrls ? 'index' : 'index.html';
  }

  return addLeadingSlash(
    [versionPart, langPart, purePathPart].filter(Boolean).join('/'),
  );
}

export function replaceVersion(
  rawUrl: string,
  version: {
    current: string;
    target: string;
    default: string;
  },
  base = '',
  cleanUrls = false,
  isPageNotFound = false,
) {
  let url = removeBase(rawUrl, base);
  // rspress.rs/builder + switch to en -> rspress.rs/builder/en/index.html
  if (!url || isPageNotFound) {
    url = cleanUrls ? '/index' : '/index.html';
  }
  let versionPart = '';

  const parts = url.split('/').filter(Boolean);

  if (version.target !== version.default) {
    versionPart = version.target;
    if (version.current !== version.default) {
      parts.shift();
    }
  } else {
    parts.shift();
  }

  let restPart = parts.join('/') || '';

  if (versionPart && !restPart) {
    restPart = cleanUrls ? 'index' : 'index.html';
  }

  return addLeadingSlash([versionPart, restPart].filter(Boolean).join('/'));
}

export const parseUrl = (
  url: string,
): {
  url: string;
  hash: string;
  search: string;
} => {
  const [withoutHash, hash = ''] = url.split('#');
  const [withoutSearch, search = ''] = withoutHash.split('?');
  return {
    url: withoutSearch,
    search,
    hash,
  };
};

export function normalizeHref(
  url?: string,
  cleanUrls = false,
  assetExtensions: string[] = [],
): string {
  if (!url) {
    return '/';
  }
  if (isExternalUrl(url)) {
    return url;
  }
  if (url.startsWith('#')) {
    return url;
  }
  if (!url.startsWith('/')) {
    return url;
  }

  // eslint-disable-next-line prefer-const
  let { url: cleanUrl, hash, search } = parseUrl(safeDecodeURIComponent(url));

  // 1. cleanUrls: false
  if (!cleanUrls) {
    const hasExt =
      cleanUrl.endsWith('.html') ||
      assetExtensions.some(i => cleanUrl.endsWith(i));

    if (!hasExt) {
      if (cleanUrl.endsWith('/')) {
        cleanUrl += 'index.html';
      } else {
        cleanUrl += '.html';
      }
    }
  } else {
    // 2. cleanUrls: true
    if (cleanUrl.endsWith('.html')) {
      cleanUrl = cleanUrl.replace(/\.html$/, '');
    }
    if (cleanUrls && cleanUrl.endsWith('/index')) {
      cleanUrl = cleanUrl.replace(/\/index$/, '/');
    }
  }

  const finalUrl = [
    cleanUrl,
    search ? `?${search}` : '',
    hash ? `#${hash}` : '',
  ].join('');
  return addLeadingSlash(finalUrl);
}

/**
 * Like `decodeURIComponent`, but keeps the original value instead of
 * throwing when it contains malformed percent-encoding (e.g. a raw `%`
 * in a user-authored link), which must not break page compilation.
 */
export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function withoutLang(path: string, langs: string[]) {
  const lang = langs.find(
    item => path === `/${item}` || path.startsWith(`/${item}/`),
  );
  return addLeadingSlash(
    lang === undefined ? path : path.slice(lang.length + 1),
  );
}

function normalizeSlash(url: string) {
  return removeTrailingSlash(addLeadingSlash(normalizePosixPath(url)));
}

export function withBase(url: string, base: string): string {
  const normalizedUrl = addLeadingSlash(url);
  const normalizedBase = normalizeSlash(base);

  const hasBase =
    normalizedUrl === normalizedBase ||
    normalizedUrl.startsWith(`${normalizedBase}/`);
  if (hasBase) {
    // normalizedUrl => '/base' base => '/base/'
    if (`${normalizedUrl}/` === base) {
      return base;
    }
    return normalizedUrl;
  }

  return `${normalizedBase}${normalizedUrl}`;
}

export function withSiteOrigin(url: string, siteOrigin?: string): string {
  if (!siteOrigin || isExternalUrl(url)) {
    return url;
  }
  return new URL(addLeadingSlash(url), addTrailingSlash(siteOrigin)).href;
}

export function removeBase(url: string, base: string) {
  const normalizedUrl = addLeadingSlash(url);
  const normalizedBase = normalizeSlash(base);
  const hasBase =
    normalizedUrl === normalizedBase ||
    normalizedUrl.startsWith(`${normalizedBase}/`);
  const removedBaseUrl = hasBase
    ? normalizedUrl.slice(normalizedBase.length)
    : normalizedUrl;
  if (removedBaseUrl === '') {
    return '/';
  }
  return removedBaseUrl;
}

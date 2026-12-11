import {
  addLeadingSlash,
  normalizeHrefInRuntime,
  pathnameToRouteService,
  removeBase,
  useLocation,
  usePage,
  useSite,
  useVersion,
} from '@rspress/core/runtime';
import { getLocaleStorageKey } from '@rspress/shared';
import type { MouseEvent } from 'react';

function replaceLang(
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
  cleanUrls: boolean,
  isPageNotFound: boolean,
) {
  let url = removeBase(rawUrl);
  // rspress.rs/builder + switch to en -> rspress.rs/builder/en/index.html
  if (!url || isPageNotFound) {
    url = '/';
  }

  url = normalizeHrefInRuntime(url);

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

export function useLangsMenu() {
  const { page } = usePage();
  const { site } = useSite();
  const currentVersion = useVersion();
  const { pathname, search } = useLocation();
  const defaultLang = site.lang || '';
  const defaultVersion = site.multiVersion.default || '';
  const localeLanguages = Object.values(
    site.locales || site.themeConfig.locales || {},
  );
  const cleanUrls = site.route?.cleanUrls || false;
  const hasMultiLanguage = localeLanguages.length > 1;
  const { lang: currentLang, pageType } = page;

  const onLocaleSelect = (event: MouseEvent<HTMLElement>) => {
    const localeRedirect =
      site.route?.localeRedirect ?? site.themeConfig.localeRedirect ?? 'auto';
    if (
      localeRedirect !== 'auto' ||
      !defaultLang ||
      event.altKey ||
      event.button !== (event.type === 'auxclick' ? 1 : 0)
    ) {
      return;
    }

    const target = event.target as Node;
    const element = target instanceof Element ? target : target.parentElement;
    const link = element?.closest<HTMLAnchorElement>('a[hreflang]');
    if (
      !link ||
      !localeLanguages.some(locale => locale.lang === link.hreflang)
    ) {
      return;
    }

    try {
      localStorage.setItem(getLocaleStorageKey(site.base), link.hreflang);
    } catch {
      return;
    }
  };

  const translationMenuData = hasMultiLanguage
    ? {
        items: localeLanguages.map(item => {
          const isCurrentLang = item.lang === currentLang;

          return {
            text: item?.label,
            link: isCurrentLang
              ? ''
              : replaceLang(
                  pathname + search,
                  {
                    current: currentLang,
                    target: item.lang,
                    default: defaultLang,
                  },
                  {
                    current: currentVersion,
                    default: defaultVersion,
                  },
                  cleanUrls,
                  pageType === '404',
                ),
            lang: item.lang,
            rel: 'alternate',
          };
        }),
        activeValue: localeLanguages.find(item => currentLang === item.lang)
          ?.label,
      }
    : { items: [] };
  return { ...translationMenuData, onLocaleSelect };
}

function replaceVersion(
  rawUrl: string,
  version: {
    current: string;
    target: string;
    default: string;
  },
  cleanUrls: boolean,
  isPageNotFound: boolean,
) {
  let url = removeBase(rawUrl);
  // rspress.rs/builder + switch to en -> rspress.rs/builder/en/index.html
  if (!url || isPageNotFound) {
    url = normalizeHrefInRuntime('/');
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

export function useVersionsMenu() {
  const { page } = usePage();
  const { site } = useSite();
  const currentVersion = useVersion();
  const { pathname } = useLocation();
  const cleanUrls = site.route?.cleanUrls || false;
  const defaultVersion = site.multiVersion.default || '';
  const versions = site.multiVersion.versions || [];
  const langPart = site.lang && page.lang !== site.lang ? `${page.lang}/` : '';
  const versionsMenuData = {
    items: versions.map(version => {
      const link = replaceVersion(
        pathname,
        {
          current: currentVersion,
          target: version,
          default: defaultVersion,
        },
        cleanUrls,
        page.pageType === '404',
      );
      const versionPart = version === defaultVersion ? '' : `${version}/`;
      return {
        text: version,
        // Go to the version homepage if the page doesn't exist there
        link: pathnameToRouteService(link)
          ? link
          : `/${versionPart}${langPart}`,
      };
    }),
    text: currentVersion,
    activeValue: currentVersion,
  };
  return versionsMenuData;
}

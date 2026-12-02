import type { RouteMeta, UserConfig } from '@rspress/shared';
import {
  createAlternateLinksByRoute,
  type AlternateLink,
} from './ssg/alternateLinks';

const localePageMarker = '"__RSPRESS_LOCALE_PAGE__"';

function serialize(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function getLocalePageData(lang: string, links: AlternateLink[]) {
  return [
    lang,
    Object.fromEntries(
      links.map(link => [
        link.hrefLang,
        new URL(link.href, 'https://example.org').pathname,
      ]),
    ),
  ];
}

export function renderLocalePage(
  html: string,
  lang: string,
  links: AlternateLink[],
) {
  if (!html.includes(localePageMarker)) return html;
  return html.replace(localePageMarker, () =>
    serialize(getLocalePageData(lang, links)),
  );
}

export function getAutoLocaleScript(
  config: UserConfig,
  langs: string[],
  devRoutes?: () => RouteMeta[],
) {
  const base = (config.base ?? '/').replace(/\/$/, '');
  let page = localePageMarker;
  if (devRoutes) {
    const routes = devRoutes();
    const alternates = createAlternateLinksByRoute(routes, config);
    const pages = Object.fromEntries(
      routes.map(route => [
        `${base}${route.routePath}`.replace(/\/$/, ''),
        getLocalePageData(route.lang, alternates[route.routePath] ?? []),
      ]),
    );
    page = `(${serialize(pages)})[decodeURI(pathname).replace(/\\.html$/, '').replace(/\\/index$/, '/').replace(/\\/$/, '')]`;
  }
  return `(() => {
    if (/bot|spider|crawl|lighthouse/i.test(window.navigator.userAgent)) return;
    const { pathname, search, hash } = window.location;
    const page = ${page};
    const langs = ${serialize(langs)}, key = ${serialize(`rspress-locale:${base}/`)};
    function saved() { try { return localStorage.getItem(key); } catch {} }
    function save(lang) { try { localStorage.setItem(key, lang); } catch {} }
    let timer, started, remaining = 30000, switched = false;
    document.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('[data-rp-locale-menu] a[hreflang]');
      if (link && langs.includes(link.hreflang)) {
        switched = true;
        clearTimeout(timer);
        save(link.hreflang);
      }
    }, true);
    if (!page || !page[0]) return;
    const [current, links] = page;
    const stored = saved();
    let lang = langs.includes(stored) ? stored : undefined;
    for (let tag = window.navigator.language.toLowerCase(); !lang && tag; tag = tag.slice(0, Math.max(0, tag.lastIndexOf('-')))) {
      lang = langs.find(candidate => candidate.replaceAll('_', '-').toLowerCase() === tag);
    }
    lang ||= ${serialize(config.lang)};
    if (lang !== current) {
      const target = links[lang.replaceAll('_', '-')];
      if (typeof target === 'string' && target !== pathname) window.location['replace'](target + search + hash);
      return;
    }
    if (lang === stored) return;
    const dwellKey = key + ':' + lang;
    try { const left = Number(sessionStorage.getItem(dwellKey)); if (left > 0 && left < remaining) remaining = left; } catch {}
    function pause() {
      if (started === undefined || switched) return;
      clearTimeout(timer);
      remaining = Math.max(1, remaining - (performance.now() - started));
      started = undefined;
      try { sessionStorage.setItem(dwellKey, String(remaining)); } catch {}
    }
    function resume() {
      if (document.hidden || switched || started !== undefined) return;
      started = performance.now();
      timer = setTimeout(() => {
        switched = true;
        if (!langs.includes(saved())) save(lang);
        try { sessionStorage.removeItem(dwellKey); } catch {}
      }, remaining);
    }
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    resume();
  })();`.replace(/\n\s*/g, '');
}

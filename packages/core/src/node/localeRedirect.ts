import {
  addLeadingSlash,
  normalizePosixPath,
  removeTrailingSlash,
  type RouteMeta,
  type UserConfig,
} from '@rspress/shared';
import {
  createAlternateLinksByRoute,
  type AlternateLink,
} from './ssg/alternateLinks';

const localePageMarker = '"__RSPRESS_LOCALE_PAGE__"';

function serialize(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function normalizeBase(base?: string) {
  return removeTrailingSlash(addLeadingSlash(normalizePosixPath(base ?? '/')));
}

function getLocalePageData(lang: string, links: AlternateLink[]) {
  const currentHrefLang = lang?.replaceAll('_', '-');
  return [
    lang,
    Object.fromEntries(
      links
        .filter(link => link.hrefLang !== currentHrefLang)
        .map(link => [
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
  devRoutes?: RouteMeta[],
) {
  const base = normalizeBase(config.base);
  let page = localePageMarker;
  if (devRoutes) {
    const alternates = createAlternateLinksByRoute(devRoutes, config);
    const pages = Object.fromEntries(
      devRoutes.map(route => [
        `${base}${route.routePath}`.replace(/\/$/, '').toLowerCase(),
        getLocalePageData(route.lang, alternates[route.routePath] ?? []),
      ]),
    );
    page = `(() => { try { return (${serialize(pages)})[decodeURI(pathname).replace(/\\.html$/i, '').replace(/\\/index$/i, '/').replace(/\\/$/, '').toLowerCase()]; } catch {} })()`;
  }
  return `(() => {
    const n = window.navigator;
    if (/bot|spider|crawl|lighthouse/i.test(n.userAgent)) return;
    const { pathname, search, hash } = window.location, p = ${page};
    if (!p || !p[0]) return;
    const L = ${serialize(langs)}, N = s => (s || '').replaceAll('_', '-').toLowerCase();
    let g;
    try { g = localStorage.getItem(${serialize(`rspress-locale:${base}/`)}); } catch {}
    if (!L.includes(g)) {
      g = undefined;
      const B = n.languages && n.languages[0] === n.language ? n.languages : [n.language];
      for (const r of B) {
        const t = N(r);
        for (let c = t; c && !g; c = c.slice(0, Math.max(0, c.lastIndexOf('-')))) g = L.find(x => N(x) === c);
        if (!g && t) { const b = t.split('-')[0]; g = L.find(x => N(x).split('-')[0] === b); }
        if (g) break;
      }
    }
    if (g && g !== p[0]) {
      const u = p[1] && p[1][g.replaceAll('_', '-')];
      if (typeof u === 'string' && u !== pathname) window.location['replace'](u + search + hash);
      else window.__rpNoDwell = 1;
    }
  })();`.replace(/\n\s*/g, '');
}

import {
  addLeadingSlash,
  getLocaleStorageKey,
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
  let page = localePageMarker;
  if (devRoutes) {
    const base = normalizeBase(config.base);
    const alternates = createAlternateLinksByRoute(devRoutes, config);
    const pages = Object.fromEntries(
      devRoutes.map(route => [
        `${base}${route.routePath}`.replace(/\/$/, '').toLowerCase(),
        getLocalePageData(route.lang, alternates[route.routePath] ?? []),
      ]),
    );
    page = `(() => { try { return (${serialize(pages)})[decodeURI(pathname).replace(/\\.html$/i, '').replace(/\\/index$/i, '/').replace(/\\/$/, '').toLowerCase()]; } catch {} })()`;
  }
  const hasRegionalLocale = langs.some(lang => /[-_]/.test(lang));
  const matchBrowserScript = hasRegionalLocale
    ? `const B = (n.languages && N(n.languages[0]) === N(n.language) ? n.languages : [n.language]).map(N).filter(Boolean);
      const spec = t => {
        const s = t.split('-'), c = [t];
        if (s.length > 2) c.push(s[0] + '-' + s[2]);
        for (let i = s.length - 1; i > 1; i--) c.push(s.slice(0, i).join('-'));
        for (const k of c) { const h = L.find(x => N(x) === k); if (h) return h; }
      };
      for (let i = 0; i < B.length && !g; i++) {
        const b = B[i].split('-')[0];
        g = spec(B[i]);
        for (let j = i + 1; j < B.length && !g; j++) if (B[j].split('-')[0] === b) g = spec(B[j]);
        if (!g) g = L.find(x => N(x) === b) || L.find(x => N(x).split('-')[0] === b);
      }`
    : `const B = n.languages && N(n.languages[0]) === N(n.language) ? n.languages : [n.language];
      for (const r of B) if ((g = L.find(x => N(x) === N(r).split('-')[0]))) break;`;
  return `(() => {
    const n = window.navigator;
    if (/bot|spider|crawl|lighthouse/i.test(n.userAgent)) return;
    const { pathname, search, hash } = window.location, p = ${page};
    if (!p || !p[0]) return;
    const L = ${serialize(langs)}, N = s => (s || '').replaceAll('_', '-').toLowerCase();
    let g;
    try { g = localStorage.getItem(${serialize(getLocaleStorageKey(config.base))}); } catch {}
    if (!L.includes(g)) {
      g = undefined;
      ${matchBrowserScript}
    }
    if (g && g !== p[0]) {
      const u = p[1] && p[1][g.replaceAll('_', '-')];
      if (typeof u === 'string' && u !== pathname) window.location['replace'](u + search + hash);
    }
  })();`.replace(/\n\s*/g, '');
}

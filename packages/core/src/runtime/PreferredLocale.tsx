import { normalizeHref, replaceLang } from '@rspress/shared';
import { useEffect, useRef } from 'react';
import {
  useLocation,
  useNavigate,
  usePage,
  useSite,
  pathnameToRouteService,
} from '@rspress/core/runtime';

export function PreferredLocale() {
  const { site } = useSite();
  const { page } = usePage();
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const key = `rspress-preferred-locale:${site.base}`;
  const memory = useRef<string | null>(null);

  useEffect(() => {
    // Desktop and mobile switchers both render same-origin alternate links.
    function remember(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>(
        '[data-rspress-locale-menu] a[hreflang]',
      );
      if (
        !link ||
        link.origin !== location.origin ||
        !site.locales.some(l => l.lang === link.hreflang)
      )
        return;
      try {
        localStorage.setItem(key, link.hreflang);
        memory.current = null;
      } catch {
        // The choice still applies to navigation in this tab.
        memory.current = link.hreflang;
      }
    }
    document.addEventListener('click', remember, true);
    return () => document.removeEventListener('click', remember, true);
  }, [site, key]);

  useEffect(() => {
    if (
      page.pageType === '404' ||
      !page.lang ||
      /bot|spider|crawl|lighthouse/i.test(navigator.userAgent)
    )
      return;
    function apply() {
      let saved = memory.current;
      try {
        saved ??= localStorage.getItem(key);
      } catch {
        // Storage can be unavailable in restricted browsing contexts.
      }
      const langs = site.locales.map(locale => locale.lang);
      let target = langs.find(lang => lang === saved);
      let browserTag = navigator.language.toLowerCase();
      while (!target && browserTag) {
        target = langs.find(
          lang => lang.toLowerCase().replaceAll('_', '-') === browserTag,
        );
        const separator = browserTag.lastIndexOf('-');
        browserTag = separator < 0 ? '' : browserTag.slice(0, separator);
      }
      target ??= site.lang;
      if (!target || target === page.lang) return;
      const candidate = replaceLang(
        page.routePath,
        { current: page.lang, default: site.lang, target },
        { current: page.version, default: site.multiVersion.default },
      );
      const route = pathnameToRouteService(candidate);
      if (route?.lang === target) {
        void navigate(
          {
            pathname: normalizeHref(route.path, Boolean(site.route.cleanUrls)),
            search,
            hash,
          },
          { replace: true },
        );
      }
    }
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) {
        memory.current = null;
        apply();
      }
    }
    apply();
    window.addEventListener('languagechange', apply);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('languagechange', apply);
      window.removeEventListener('storage', sync);
    };
  }, [page, site, key, search, hash, navigate]);

  return null;
}

import {
  addLeadingSlash,
  normalizePosixPath,
  removeTrailingSlash,
} from '@rspress/shared';
import { useEffect, useRef } from 'react';
import { useSite } from './hooks/useSite';

const BOT_REGEXP = /bot|spider|crawl|lighthouse/i;
const DWELL_DURATION_MS = 30_000;

type LocaleWindow = Window & {
  __rpNoDwell?: number;
};

export interface LocalePreferenceController {
  setLang: (lang: string) => void;
  dispose: () => void;
}

export function getLocaleStorageKey(base?: string): string {
  const normalizedBase = removeTrailingSlash(
    addLeadingSlash(normalizePosixPath(base ?? '/')),
  );
  return `rspress-locale:${normalizedBase}/`;
}

export function createLocalePreferenceController(options: {
  langs: string[];
  base?: string;
  win?: LocaleWindow;
  doc?: Document;
}): LocalePreferenceController {
  const { langs, base } = options;
  const win = options.win ?? (window as LocaleWindow);
  const doc = options.doc ?? document;
  const key = getLocaleStorageKey(base);

  const saved = (): string | null => {
    try {
      return win.localStorage.getItem(key);
    } catch {
      return null;
    }
  };

  const save = (lang: string): void => {
    try {
      win.localStorage.setItem(key, lang);
    } catch {
      // Ignore storage access errors (e.g. private mode or disabled cookies).
    }
  };

  const readSession = (sessionKey: string): string | null => {
    try {
      return win.sessionStorage.getItem(sessionKey);
    } catch {
      return null;
    }
  };

  const writeSession = (sessionKey: string, value: string): void => {
    try {
      win.sessionStorage.setItem(sessionKey, value);
    } catch {
      // Ignore storage access errors (e.g. private mode or disabled cookies).
    }
  };

  const removeSession = (sessionKey: string): void => {
    try {
      win.sessionStorage.removeItem(sessionKey);
    } catch {
      // Ignore storage access errors (e.g. private mode or disabled cookies).
    }
  };

  const dwellKey = (lang: string) => `${key}:${lang}`;

  let timer: number | undefined;
  let started: number | undefined;
  let activeLang: string | undefined;
  let remaining = DWELL_DURATION_MS;
  let dwellStopped = langs.includes(saved() ?? '');
  let listeningDwell = false;

  const pause = () => {
    if (started === undefined || !activeLang || dwellStopped) return;
    win.clearTimeout(timer);
    timer = undefined;
    remaining = Math.max(1, remaining - (win.performance.now() - started));
    started = undefined;
    writeSession(dwellKey(activeLang), String(remaining));
  };

  const onVisibilityChange = () => {
    if (doc.hidden) {
      pause();
    } else {
      resume();
    }
  };

  const stopDwell = () => {
    dwellStopped = true;
    win.clearTimeout(timer);
    timer = undefined;
    started = undefined;
    if (activeLang) {
      removeSession(dwellKey(activeLang));
      activeLang = undefined;
    }
    if (listeningDwell) {
      listeningDwell = false;
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      win.removeEventListener('pagehide', pause);
      win.removeEventListener('pageshow', resume);
    }
  };

  const resume = () => {
    if (doc.hidden || !activeLang || dwellStopped || started !== undefined) {
      return;
    }
    if (langs.includes(saved() ?? '')) {
      stopDwell();
      return;
    }
    started = win.performance.now();
    const lang = activeLang;
    timer = win.setTimeout(() => {
      stopDwell();
      if (!langs.includes(saved() ?? '')) {
        save(lang);
      }
    }, remaining);
  };

  const onMenuInteraction = (event: MouseEvent) => {
    if (
      event.altKey ||
      (event.type === 'click' ? event.button !== 0 : event.button !== 1)
    ) {
      return;
    }
    const target = event.target as Node | null;
    const element =
      target && 'closest' in target
        ? (target as Element)
        : (target?.parentElement ?? null);
    const link = element?.closest?.(
      '[data-rp-locale-menu] a[hreflang]',
    ) as HTMLAnchorElement | null;
    if (link && langs.includes(link.hreflang)) {
      stopDwell();
      save(link.hreflang);
    }
  };

  const listenerOptions: AddEventListenerOptions = {
    capture: true,
    passive: true,
  };
  doc.addEventListener('click', onMenuInteraction, listenerOptions);
  doc.addEventListener('auxclick', onMenuInteraction, listenerOptions);

  const setLang = (nextLang: string) => {
    if (dwellStopped) return;
    if (langs.includes(saved() ?? '')) {
      stopDwell();
      return;
    }
    if (nextLang === activeLang) return;
    pause();
    activeLang = langs.includes(nextLang) ? nextLang : undefined;
    if (!activeLang) return;
    if (!listeningDwell) {
      listeningDwell = true;
      doc.addEventListener('visibilitychange', onVisibilityChange);
      win.addEventListener('pagehide', pause);
      win.addEventListener('pageshow', resume);
    }
    remaining = DWELL_DURATION_MS;
    const left = Number(readSession(dwellKey(activeLang)));
    if (left > 0 && left < remaining) {
      remaining = left;
    }
    resume();
  };

  const dispose = () => {
    pause();
    win.clearTimeout(timer);
    timer = undefined;
    started = undefined;
    if (listeningDwell) {
      listeningDwell = false;
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      win.removeEventListener('pagehide', pause);
      win.removeEventListener('pageshow', resume);
    }
    doc.removeEventListener('click', onMenuInteraction, listenerOptions);
    doc.removeEventListener('auxclick', onMenuInteraction, listenerOptions);
  };

  return { setLang, dispose };
}

export function useLocalePreference(
  routePath: string,
  pageType: string,
  lang: string,
): void {
  const { site } = useSite();
  const localeRedirect =
    site.route?.localeRedirect ?? site.themeConfig?.localeRedirect ?? 'auto';
  const locales = site.locales ?? site.themeConfig?.locales ?? [];
  const enabled =
    !import.meta.env.SSR &&
    localeRedirect === 'auto' &&
    Boolean(site.lang) &&
    locales.length >= 2;
  const langsKey = locales.map(locale => locale.lang).join('\0');

  const controllerRef = useRef<LocalePreferenceController | null>(null);
  const skippedInitialRouteRef = useRef<string | undefined>(undefined);
  const initializedSkipRef = useRef(false);

  if (enabled && !initializedSkipRef.current) {
    initializedSkipRef.current = true;
    const win = window as LocaleWindow;
    if (win.__rpNoDwell) {
      skippedInitialRouteRef.current = routePath;
      delete win.__rpNoDwell;
    }
  }

  useEffect(() => {
    if (!enabled || BOT_REGEXP.test(window.navigator.userAgent)) {
      return;
    }
    const controller = createLocalePreferenceController({
      langs: langsKey.split('\0'),
      base: site.base,
    });
    controllerRef.current = controller;
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [enabled, langsKey, site.base]);

  useEffect(() => {
    if (!enabled || !controllerRef.current) {
      return;
    }
    if (
      skippedInitialRouteRef.current !== undefined &&
      routePath === skippedInitialRouteRef.current
    ) {
      return;
    }
    skippedInitialRouteRef.current = undefined;
    controllerRef.current.setLang(pageType === '404' ? '' : lang);
  }, [enabled, routePath, pageType, lang]);
}

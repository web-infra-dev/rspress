import { describe, expect, rs, test } from '@rstest/core';
import {
  createLocalePreferenceController,
  getLocaleStorageKey,
} from './localePreference';

rs.mock('virtual-site-data', () => ({
  default: {
    base: '/',
    route: {},
    themeConfig: {},
    lang: 'zh',
    locales: [],
  },
}));

function createHarness(
  options: {
    langs?: string[];
    base?: string;
    storage?: Map<string, string>;
    session?: Map<string, string>;
    hidden?: boolean;
  } = {},
) {
  const storage = options.storage ?? new Map<string, string>();
  const session = options.session ?? new Map<string, string>();
  const docListeners = new Map<string, Set<(event: unknown) => void>>();
  const winListeners = new Map<string, Set<(event: unknown) => void>>();
  const timers = new Map<number, { fn: () => void; at: number }>();
  let nextTimerId = 1;
  let now = 0;

  const add = (
    map: Map<string, Set<(event: unknown) => void>>,
    type: string,
    fn: (event: unknown) => void,
  ) => {
    const set = map.get(type) ?? new Set();
    set.add(fn);
    map.set(type, set);
  };
  const remove = (
    map: Map<string, Set<(event: unknown) => void>>,
    type: string,
    fn: (event: unknown) => void,
  ) => {
    map.get(type)?.delete(fn);
  };

  const doc = {
    hidden: options.hidden ?? false,
    addEventListener: (type: string, fn: (event: unknown) => void) =>
      add(docListeners, type, fn),
    removeEventListener: (type: string, fn: (event: unknown) => void) =>
      remove(docListeners, type, fn),
  };

  const win = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
    sessionStorage: {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => {
        session.set(key, value);
      },
      removeItem: (key: string) => {
        session.delete(key);
      },
    },
    performance: { now: () => now },
    setTimeout: (fn: () => void, delay: number) => {
      const id = nextTimerId++;
      timers.set(id, { fn, at: now + delay });
      return id;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
    addEventListener: (type: string, fn: (event: unknown) => void) =>
      add(winListeners, type, fn),
    removeEventListener: (type: string, fn: (event: unknown) => void) =>
      remove(winListeners, type, fn),
  };

  const controller = createLocalePreferenceController({
    langs: options.langs ?? ['zh', 'en', 'fr'],
    base: options.base ?? '/',
    win: win as unknown as Window,
    doc: doc as unknown as Document,
  });

  const advance = (ms: number) => {
    const target = now + ms;
    while (true) {
      let next: [number, { fn: () => void; at: number }] | undefined;
      for (const entry of timers.entries()) {
        if (entry[1].at <= target && (!next || entry[1].at < next[1].at)) {
          next = entry;
        }
      }
      if (!next) break;
      timers.delete(next[0]);
      now = next[1].at;
      next[1].fn();
    }
    now = target;
  };

  const dispatchDoc = (type: string, event: unknown = {}) => {
    for (const fn of docListeners.get(type) ?? []) fn(event);
  };

  const dispatchWin = (type: string, event: unknown = {}) => {
    for (const fn of winListeners.get(type) ?? []) fn(event);
  };

  return {
    controller,
    storage,
    session,
    doc,
    docListeners,
    winListeners,
    advance,
    dispatchDoc,
    dispatchWin,
  };
}

describe('localePreference', () => {
  test('normalizes storage keys for base paths', () => {
    expect(getLocaleStorageKey()).toBe('rspress-locale:/');
    expect(getLocaleStorageKey('/')).toBe('rspress-locale:/');
    expect(getLocaleStorageKey('docs/')).toBe('rspress-locale:/docs/');
    expect(getLocaleStorageKey('/docs')).toBe('rspress-locale:/docs/');
  });

  test('persists left, modified, and middle clicks on language menu links and ignores alt/right clicks', () => {
    const makeLink = (hreflang: string) => ({
      hreflang,
      closest: (selector: string) =>
        selector === '[data-rp-locale-menu] a[hreflang]' ? { hreflang } : null,
    });

    const h = createHarness();
    h.controller.setLang('en');

    h.dispatchDoc('click', {
      type: 'click',
      button: 0,
      altKey: true,
      target: makeLink('zh'),
    });
    expect(h.storage.get('rspress-locale:/')).toBeUndefined();

    h.dispatchDoc('auxclick', {
      type: 'auxclick',
      button: 2,
      target: makeLink('zh'),
    });
    expect(h.storage.get('rspress-locale:/')).toBeUndefined();

    h.dispatchDoc('click', {
      type: 'click',
      button: 0,
      metaKey: true,
      target: makeLink('zh'),
    });
    expect(h.storage.get('rspress-locale:/')).toBe('zh');
    expect(h.docListeners.get('visibilitychange')?.size ?? 0).toBe(0);

    h.dispatchDoc('auxclick', {
      type: 'auxclick',
      button: 1,
      target: makeLink('fr'),
    });
    expect(h.storage.get('rspress-locale:/')).toBe('fr');

    // Text node target falls back to parentElement.
    h.dispatchDoc('click', {
      type: 'click',
      button: 0,
      target: { parentElement: makeLink('en') },
    });
    expect(h.storage.get('rspress-locale:/')).toBe('en');
  });

  test('pauses and switches per-language dwell tracking across SPA navigation', () => {
    const h = createHarness();
    h.controller.setLang('en');
    h.advance(5000);

    h.controller.setLang('zh');
    expect(h.session.get('rspress-locale:/:en')).toBe('25000');

    h.advance(25000);
    expect(h.storage.get('rspress-locale:/')).toBeUndefined();

    h.advance(5000);
    expect(h.storage.get('rspress-locale:/')).toBe('zh');
    expect(h.docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
    expect(h.winListeners.get('pagehide')?.size ?? 0).toBe(0);
    expect(h.winListeners.get('pageshow')?.size ?? 0).toBe(0);
  });

  test('pauses when tab is hidden or on 404 routes and resumes remaining dwell time', () => {
    const h = createHarness();
    h.controller.setLang('en');
    h.advance(10000);

    h.doc.hidden = true;
    h.dispatchDoc('visibilitychange');
    h.advance(60000);
    expect(h.storage.get('rspress-locale:/')).toBeUndefined();

    h.doc.hidden = false;
    h.dispatchDoc('visibilitychange');
    h.advance(5000);

    // 404 route pauses dwell without saving.
    h.controller.setLang('');
    h.advance(60000);
    expect(h.storage.get('rspress-locale:/')).toBeUndefined();

    // Returning to en resumes from 15000ms remaining.
    h.controller.setLang('en');
    h.advance(14999);
    expect(h.storage.get('rspress-locale:/')).toBeUndefined();
    h.advance(1);
    expect(h.storage.get('rspress-locale:/')).toBe('en');
  });

  test('skips dwell listeners completely for returning visitors with a saved preference', () => {
    const h = createHarness({
      storage: new Map([['rspress-locale:/', 'en']]),
    });
    h.controller.setLang('en');
    expect(h.docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
    expect(h.winListeners.get('pagehide')?.size ?? 0).toBe(0);
    expect(h.winListeners.get('pageshow')?.size ?? 0).toBe(0);
  });
});

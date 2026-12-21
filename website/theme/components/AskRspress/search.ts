// MIT © 2026 SoonIter. Shared with github.com/SoonIter/rspress-llms-model.
export type Locale = 'en' | 'zh';
export interface Page {
  path: string;
  title: string;
  description: string;
}

export interface Header {
  version: 1;
  locale: Locale;
  pages: Page[];
  features: string[];
  bias: number[];
  scale: number;
}

const stop = new Set(
  'a an and s t d are as at be by can change write do does for from how i in is it my of on or that the this to use using what when where which why with you your rspress 如何 怎么 怎样 什么 么是 一个 我的 可以 为什么 是否 需要 进行 支持 实现 使用 无法 我想'.split(
    ' ',
  ),
);

// Preserve technical identifiers. Overlapping Han pairs need no dictionary.
export function tokenize(text: string) {
  const terms = new Set<string>();
  const chunks: string[] =
    text
      .slice(0, 512)
      .normalize('NFKC')
      .toLowerCase()
      .match(/\p{Script=Han}+|@?[a-z0-9_]+(?:[./-][a-z0-9_]+)*/gu) ?? [];
  for (const chunk of chunks) {
    if (/\p{Script=Han}/u.test(chunk)) {
      for (let i = 1; i < chunk.length; i++) {
        const term = chunk.slice(i - 1, i + 1);
        if (!stop.has(term)) terms.add(term);
      }
    } else if (!stop.has(chunk)) {
      terms.add(chunk);
    }
  }
  // Keep the product name only for introductory questions with no other terms.
  if (!terms.size && chunks.includes('rspress')) terms.add('rspress');
  return [...terms];
}

export function createSearch(buffer: ArrayBuffer, lang: Locale) {
  const size = new DataView(buffer).getUint32(0, true);
  const header: Header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, size)),
  );
  const { pages, features, bias, scale } = header;
  const weights = new Int8Array(buffer, 4 + size);
  if (
    header.locale !== lang ||
    header.version !== 1 ||
    !(scale > 0) ||
    !pages.length ||
    bias.length !== pages.length ||
    weights.length !== pages.length * features.length ||
    pages.some(p => !/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/?$/.test(p.path))
  ) {
    throw new Error('Invalid Rspress model');
  }
  const lookup = new Map(features.map((f, i) => [f, i]));
  // Recover exact identifiers even when the classifier has only seen
  // them inside long descriptions. Index whole terms, never substrings.
  const mentions = new Map<string, number[]>();
  pages.forEach((page, i) => {
    for (const term of tokenize(page.title + ' ' + page.description)) {
      if (/^[a-z_@]/.test(term) && term !== 'rspress') {
        const ids = mentions.get(term) ?? [];
        ids.push(i);
        mentions.set(term, ids);
      }
    }
  });
  return function search(query: string) {
    const scores = bias.slice();
    let matched = 0;
    const terms = tokenize(query);
    for (const term of terms) {
      const column = lookup.get(term);
      if (column === undefined) continue;
      matched++;
      const offset = column * pages.length;
      for (let i = 0; i < pages.length; i++)
        scores[i] += weights[offset + i] * scale;
    }
    if (terms.length === 1) {
      const ids = mentions.get(terms[0]);
      if (ids) {
        for (const i of ids) scores[i] = Math.max(0, scores[i]) + 0.4;
      }
    }
    if (!matched) return [];
    // NLP.js uses a scaled rectifier. Scores are uncalibrated.
    const ranked = pages
      .map((page, i) => ({
        title: page.title,
        description: page.description,
        href: (lang === 'zh' ? '/zh' : '') + page.path,
        score:
          page.title.toLowerCase() === query.trim().toLowerCase()
            ? Math.max(1, scores[i])
            : Math.max(0, scores[i]),
      }))
      .sort((a, b) => b.score - a.score);
    // A single shared word in a long question is weak evidence.
    const weak = matched === 1 && terms.length > 2;
    const floor = Math.max(weak ? 0.46 : 0.14, ranked[0].score * 0.32);
    return ranked.slice(0, 3).filter(item => item.score >= floor);
  };
}

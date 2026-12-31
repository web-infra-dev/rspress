import { Link } from '@rspress/core/theme-original';
import type { SearchProps } from '@rspress/plugin-algolia/runtime';
import type { createSearch, Locale } from './search';
import styles from './index.module.scss';

type TransformClient = NonNullable<
  SearchProps['docSearchProps']['transformSearchClient']
>;
type Search = ReturnType<typeof createSearch>;

const models = new Map<Locale, Promise<Search | null>>();

function loadModel(lang: Locale) {
  const cached = models.get(lang);
  if (cached) return cached;

  const model = Promise.all([
    import('./search'),
    fetch(`/ask-rspress/${lang}.bin`).then(response => {
      if (!response.ok) throw new Error(response.statusText);
      return response.arrayBuffer();
    }),
  ])
    .then(([{ createSearch }, bytes]) => createSearch(bytes, lang))
    .catch(() => {
      models.delete(lang);
      return null;
    });
  models.set(lang, model);
  return model;
}

// DocSearch renders stored titles as HTML in recent searches and favorites.
function escapeText(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function withRecommendations(lang: Locale): TransformClient {
  return client => {
    // DocSearch creates the client when its modal opens.
    const model = loadModel(lang);

    async function search(...args: Parameters<typeof client.search>) {
      const response = await client.search(...args);
      const [result] = response.results;
      if (response.results.length !== 1 || !result?.hits || !result.query) {
        return response;
      }

      // Bound the extra wait on a cold start. Later queries reuse the download.
      const recommend = await Promise.race([
        model,
        new Promise<null>(resolve => setTimeout(() => resolve(null), 100)),
      ]);
      const pages = recommend?.(result.query);
      if (!pages?.length) return response;

      const suggestions = pages.map(({ href, title, description }) => ({
        objectID: `ask-rspress:${href}`,
        url: new URL(href, location.origin).href,
        type: 'lvl1',
        hierarchy: {
          lvl0:
            lang === 'zh'
              ? '智能推荐 · 本地模型'
              : 'Suggested pages · On-device',
          lvl1: escapeText(title),
        },
        content: null,
        // DocSearch strips snippets from recent searches and favorites.
        _snippetResult: {
          hierarchy: { lvl1: { value: title } },
          content: { value: description },
        },
      }));

      // Keep Algolia's section links even when we recommend the whole page.
      const paths = new Set(pages.map(page => page.href));
      const hits = result.hits.filter((hit: { url: string }) => {
        const { pathname, search, hash } = new URL(hit.url);
        return !paths.has(pathname + search + hash);
      });
      const added = suggestions.length + hits.length - result.hits.length;
      return {
        ...response,
        results: [
          {
            ...result,
            hits: [...suggestions, ...hits],
            nbHits: (result.nbHits ?? result.hits.length) + added,
          },
        ],
      };
    }

    // The generic Algolia client only serves this site's DocSearch records.
    return { ...client, search: search as typeof client.search };
  };
}

export const SearchHit: NonNullable<
  SearchProps['docSearchProps']['hitComponent']
> = ({ hit, children }) => {
  if (!hit.objectID.startsWith('ask-rspress:') || !('_snippetResult' in hit)) {
    return <Link href={hit.url}>{children}</Link>;
  }

  return (
    <Link href={hit.url} className={styles.suggestion}>
      <span className={styles.copy}>
        <strong>{hit._snippetResult.hierarchy.lvl1.value}</strong>
        <span>{hit._snippetResult.content.value}</span>
      </span>
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 8h10m-4-4 4 4-4 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  );
};

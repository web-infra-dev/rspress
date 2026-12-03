import { useEffect } from 'react';
import {
  getLlmsOutputPrefix,
  getSsgMdAssetUrl,
  routePathToMdFilename,
} from '../ssgMdPaths';
import { usePage } from './hooks/usePage';
import { useSite } from './hooks/useSite';

function updateLink(rel: string, href: string, type?: string) {
  const existing = document.head.querySelector<HTMLLinkElement>(
    `link[data-rspress-llms][rel="${rel}"]`,
  );
  const link = existing ?? document.createElement('link');
  link.rel = rel;
  if (type) link.type = type;
  link.setAttribute('href', href);
  if (!existing) {
    link.setAttribute('data-rspress-llms', '');
    document.head.append(link);
  }
  return link;
}

export function LlmsDiscoveryLinks() {
  const { page } = usePage();
  const { site } = useSite();

  useEffect(() => {
    if (!page?.pagePath) return;

    const { base, siteOrigin } = site;
    const prefix = getLlmsOutputPrefix(
      page.lang,
      page.version,
      site.lang,
      site.multiVersion.default,
    );
    const markdown = updateLink(
      'alternate',
      getSsgMdAssetUrl(routePathToMdFilename(page.routePath), base, siteOrigin),
      'text/markdown',
    );
    const index = updateLink(
      'describedby',
      getSsgMdAssetUrl(`${prefix}llms.txt`, base, siteOrigin),
    );

    return () => {
      markdown.remove();
      index.remove();
    };
  }, [page, site]);

  return null;
}

import type { AlternateLink } from '../alternateLinks';
import { renderAttrs } from './attributes';

export function renderHreflangLinks(links: AlternateLink[]): string {
  return links
    .map(
      ({ href, hrefLang }) =>
        `<link ${renderAttrs({ rel: 'alternate', hreflang: hrefLang, href })}>`,
    )
    .join('');
}

import type { RouteMeta, UserConfig } from '@rspress/shared';
import { renderAttrs } from './attributes';

export function renderConfigHead(
  head: UserConfig['head'],
  route: RouteMeta,
): string {
  return (head ?? [])
    .map(entry => {
      const tag = typeof entry === 'function' ? entry(route) : entry;
      if (!tag) return '';
      if (typeof tag === 'string') return tag;
      return `<${tag[0]} ${renderAttrs(tag[1])}>`;
    })
    .join('');
}

import { promises } from 'node:fs';
import * as NodePath from 'node:path';

// These controls depend on the site's JavaScript and styles, so they do not
// belong in feed content. Keep document images, SVGs, and custom components.
const THEME_CONTROL_CLASSES = new Set([
  'rp-llms-container',
  'rp-llms-button',
  'rp-code-button-group',
  'rp-codeblock__fold-btn',
  'rp-header-anchor',
  'rp-prompt__header-actions',
  'rp-prompt__icon',
]);

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);
// cspell:ignore noembed
const RAW_TEXT_TAGS = new Set([
  'script',
  'style',
  'textarea',
  'title',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
]);

function getClasses(tag: string): string[] {
  // Consume each whole attribute so data-class and class= inside quoted values
  // cannot be mistaken for the class attribute.
  const attributes =
    /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const attr of tag.matchAll(attributes)) {
    if (attr[1].toLowerCase() === 'class') {
      return (attr[2] ?? attr[3] ?? attr[4] ?? '').split(/\s+/);
    }
  }
  return [];
}

export async function writeFile(
  path: string,
  content: Parameters<typeof promises.writeFile>[1],
) {
  const dir = NodePath.dirname(path);
  await promises.mkdir(dir, { mode: 0o755, recursive: true });
  return promises.writeFile(path, content);
}

export async function readFile(path: string): Promise<string | null> {
  try {
    return await promises.readFile(path, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Convert routePath to HTML file path
 * e.g. '/blog/foo/' -> 'blog/foo/index.html'
 * e.g. '/blog/foo' -> 'blog/foo.html'
 */
export function routePathToHtmlPath(routePath: string): string {
  let fileName = routePath;
  if (fileName.endsWith('/')) {
    fileName = `${routePath}index.html`;
  } else {
    fileName = `${routePath}.html`;
  }
  return fileName.replace(/^\/+/, '');
}

/**
 * Extract the contents of .rspress-doc without the theme's interactive controls.
 */
export function extractHtmlContent(html: string): string | null {
  // Rspress SSG emits balanced HTML. Track its tags and slice the original
  // source instead of serializing article markup again. Quoted > and comments
  // must not affect element boundaries.
  const tags =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<\/?([a-z][\w:-]*)(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  type Element = { name: string; start: number };
  const stack: Element[] = [];
  const content: string[] = [];
  let container: Element | undefined;
  let removed: Element | undefined;
  let cursor = 0;

  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    if (!match[1]) continue;
    const tag = match[0];
    const name = match[1].toLowerCase();
    const end = tags.lastIndex;

    if (tag.startsWith('</')) {
      const index = stack.findLastIndex(element => element.name === name);
      if (index === -1) continue;
      const element = stack[index];
      stack.length = index;
      if (element === removed) {
        content.push(html.slice(cursor, element.start));
        cursor = end;
        removed = undefined;
      }
      if (element === container) {
        content.push(html.slice(cursor, match.index));
        return content.join('').trim();
      }
      continue;
    }

    const element = { name, start: match.index };
    const classes = getClasses(tag);
    const selfClosing = VOID_TAGS.has(name) || /\/\s*>$/.test(tag);
    if (!container && classes.includes('rspress-doc')) {
      if (selfClosing) return '';
      container = element;
      cursor = end;
    } else if (
      container &&
      !removed &&
      classes.some(className => THEME_CONTROL_CLASSES.has(className))
    ) {
      if (selfClosing) {
        content.push(html.slice(cursor, match.index));
        cursor = end;
      } else {
        removed = element;
      }
    }
    if (!selfClosing) {
      stack.push(element);
      if (RAW_TEXT_TAGS.has(name)) {
        // These elements may contain strings that look like HTML tags.
        const closingTag = new RegExp(`</${name}\\s*>`, 'gi');
        closingTag.lastIndex = end;
        const closing = closingTag.exec(html);
        tags.lastIndex = closing ? closing.index : html.length;
      }
    }
  }
  return null;
}

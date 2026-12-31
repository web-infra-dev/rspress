import { createRequire } from 'node:module';
import type { Heading, Parent, Root, RootContent, Table } from 'mdast';
import type { Plugin } from 'unified';

type Scan = (source: string) => Uint32Array | null;
let scan: Scan | undefined;

// The draft binding is built locally. Opting in must fail loudly if it is
// missing or incompatible. Other installations need no Rust toolchain.
export const nativeMdx: Plugin<[], Root> = function () {
  if (process.env.RSPRESS_SWC_MDX !== '1') return;
  scan ??= createRequire(import.meta.url)('../../../native/mdx/parser.node')
    .scan as Scan;
  const read = scan;
  const parse = this.parser!;
  const syntaxCount = this.data('micromarkExtensions')?.length;
  const extensionCount = this.data('fromMarkdownExtensions')?.length;
  this.parser = (source, file) => {
    // Additional syntax extensions require micromark. It still uses SWC Next
    // to parse JS, including on documents outside the native subset.
    if (
      syntaxCount !== this.data('micromarkExtensions')?.length ||
      extensionCount !== this.data('fromMarkdownExtensions')?.length ||
      /[\r\t\0]/.test(source)
    )
      return parse(source, file);
    const events = read(source);
    const tree =
      events && fromEvents(source, events, value => parse(value, file) as Root);
    return tree ?? parse(source, file);
  };
};

// The binding uses byte offsets. Both unist and ESTree use UTF-16.
function positions(source: string) {
  const offsets = new Uint32Array(Buffer.byteLength(source) + 1);
  const lines = [0];
  for (let i = 0, byte = 0; i < source.length;) {
    const code = source.codePointAt(i)!;
    offsets[byte] = i;
    if (code === 10) lines.push(i + 1);
    byte += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    i += code < 65536 ? 1 : 2;
  }
  offsets[offsets.length - 1] = source.length;
  function point(offset: number) {
    let low = 0,
      high = lines.length;
    while (low + 1 < high) {
      const mid = (low + high) >>> 1;
      if (lines[mid] <= offset) low = mid;
      else high = mid;
    }
    return { line: low + 1, column: offset - lines[low] + 1, offset };
  }
  return { offsets, point };
}

// Parse standalone MDX blocks with the configured extension to preserve
// ESTree data, JSX attributes, and comments. Shift positions once, before
// the tree is handed to any transformer.
function rebase(value: unknown, offset: number, line: number) {
  if (!value || typeof value !== 'object') return;
  if (
    'offset' in value &&
    typeof value.offset === 'number' &&
    'line' in value &&
    typeof value.line === 'number'
  ) {
    value.offset += offset;
    value.line += line;
    return;
  }
  if (
    'start' in value &&
    typeof value.start === 'number' &&
    'end' in value &&
    typeof value.end === 'number'
  ) {
    value.start += offset;
    value.end += offset;
    if ('range' in value) value.range = [value.start, value.end];
  }
  for (const child of Object.values(value)) rebase(child, offset, line);
}

// Keep the wire format in sync with native/mdx/src/lib.rs.
enum Tag {
  End = 0,
  Document = 1,
  Paragraph = 2,
  Text = 3,
  Strong = 4,
  CodeSpan = 5,
  Escape = 6,
  SoftBreak = 7,
  Quote = 8,
  ListItem = 9,
  UnorderedList = 10,
  OrderedList = 11,
  Emphasis = 12,
  Delete = 13,
  Link = 14,
  Code = 16,
  Esm = 17,
  Jsx = 18,
  Expression = 19,
  ThematicBreak = 20,
  Heading1 = 21,
  Heading6 = 26,
  Table = 27,
  Row = 28,
  Cell = 29,
}

function fromEvents(
  source: string,
  events: Uint32Array,
  fragment: (value: string) => Root,
): Root | undefined {
  const { offsets, point } = positions(source);
  const stack: Parent[] = [];
  const root: Root = { type: 'root', children: [] };
  let index = 0;
  const readOffset = () => offsets[events[index++]];
  const field = () => source.slice(readOffset(), readOffset());
  while (index < events.length) {
    const tag = events[index++];
    if (tag === Tag.End) {
      const node = stack.pop() as Root | RootContent | undefined;
      if (!node || node.type === 'mdxJsxFlowElement') return;
      if (node.type === 'tableRow') {
        // GFM includes the opening pipe and padding in cell positions.
        let boundary = node.position!.start.offset!;
        const end = node.position!.end.offset!;
        for (const [i, cell] of node.children.entries()) {
          const next =
            i === node.children.length - 1
              ? end
              : source.indexOf('|', cell.position!.end.offset!);
          if (next <= boundary || next > end) return;
          cell.position = { start: point(boundary), end: point(next) };
          boundary = next;
        }
      }
      if (node.type === 'list' || node.type === 'listItem') {
        const children: RootContent[] = node.children;
        node.spread = children.some(
          (child, i) =>
            i > 0 &&
            child.position!.start.line > children[i - 1].position!.end.line + 1,
        );
      }
      continue;
    }
    const start = readOffset(),
      end = readOffset();
    const position = { start: point(start), end: point(end) };
    if (tag === Tag.Document) {
      root.position = position;
      stack.push(root);
      continue;
    }
    const parent = stack.at(-1);
    if (!parent) return;
    const text = source.slice(start, end);
    let node: RootContent;
    switch (tag) {
      case Tag.Paragraph:
        node = { type: 'paragraph', children: [], position };
        break;
      case Tag.Text:
      case Tag.Escape:
      case Tag.SoftBreak: {
        if (
          tag === Tag.Text &&
          /\*\*|~~|[<{]|(?:https?:\/\/|www\.)|[\w.+-]@[\w-]|&(?:#\w+|[a-z]+);/i.test(
            text,
          )
        )
          return;
        const value = tag === Tag.Escape ? text.slice(1) : text;
        const previous = parent.children.at(-1);
        if (previous?.type === 'text') {
          previous.value += value;
          previous.position!.end = position.end;
          continue;
        }
        node = { type: 'text', value, position };
        break;
      }
      case Tag.Strong:
        node = { type: 'strong', children: [], position };
        break;
      case Tag.CodeSpan: {
        const length = text.match(/^`+/)?.[0].length;
        if (!length) return;
        let value = text.slice(length, -length).replaceAll('\n', ' ');
        if (value.startsWith(' ') && value.endsWith(' ') && value.trim())
          value = value.slice(1, -1);
        if (parent.type === 'tableCell') value = value.replaceAll('\\|', '|');
        node = { type: 'inlineCode', value, position };
        break;
      }
      case Tag.Quote:
        node = { type: 'blockquote', children: [], position };
        break;
      case Tag.ListItem: {
        if (/^\S+\s+\[([ xX])\]/.test(text)) return;
        node = { type: 'listItem', checked: null, children: [], position };
        break;
      }
      case Tag.UnorderedList:
      case Tag.OrderedList:
        node = {
          type: 'list',
          ordered: tag === Tag.OrderedList,
          start: tag === Tag.OrderedList ? Number.parseInt(text, 10) : null,
          children: [],
          position,
        };
        break;
      case Tag.Emphasis:
        node = { type: 'emphasis', children: [], position };
        break;
      case Tag.Delete:
        node = { type: 'delete', children: [], position };
        break;
      case Tag.Link: {
        const url = field(),
          title = field() || null;
        if (/[\\&]/.test(url) || title) return;
        node = { type: 'link', url, title, children: [], position };
        break;
      }
      case Tag.Code: {
        const lang = field() || null,
          meta = field() || null;
        const first = text.indexOf('\n');
        const marker = text.match(/^[~`]+/)?.[0];
        const last = text.lastIndexOf('\n');
        if (
          !marker ||
          first < 0 ||
          text.slice(last + 1).trim() !== marker ||
          position.start.column !== 1 ||
          /[\\&]/.test(text.slice(0, first))
        )
          return;
        node = {
          type: 'code',
          lang,
          meta,
          value: text.slice(first + 1, last),
          position,
        };
        break;
      }
      case Tag.Esm:
      case Tag.Jsx:
      case Tag.Expression: {
        if (
          position.start.column !== 1 ||
          (parent !== root && parent.type !== 'mdxJsxFlowElement')
        )
          return;
        if (tag === Tag.Jsx && text.startsWith('</')) {
          const element = stack.pop() as RootContent;
          if (
            element.type !== 'mdxJsxFlowElement' ||
            text !== '</' + element.name + '>'
          )
            return;
          element.position!.end = position.end;
          continue;
        }
        const opening =
          tag === Tag.Jsx &&
          /^<[A-Za-z][\w.-]*(?: [^<>]*)?>$/.test(text) &&
          !text.endsWith('/>');
        if (tag === Tag.Jsx && !opening && !text.endsWith('/>')) return;
        let block: Root;
        try {
          block = fragment(opening ? text.slice(0, -1) + '/>' : text);
        } catch {
          return;
        }
        const child = block.children[0];
        if (
          block.children.length !== 1 ||
          child.type !==
            (tag === Tag.Esm
              ? 'mdxjsEsm'
              : tag === Tag.Jsx
                ? 'mdxJsxFlowElement'
                : 'mdxFlowExpression')
        )
          return;
        rebase(child, start, position.start.line - 1);
        parent.children.push(child);
        if (opening && child.type === 'mdxJsxFlowElement') stack.push(child);
        continue;
      }
      case Tag.ThematicBreak:
        node = { type: 'thematicBreak', position };
        break;
      case Tag.Table: {
        const delimiter = text.split('\n', 2)[1];
        if (!delimiter) return;
        const align: Table['align'] = delimiter
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map(cell => {
            const col = cell.trim();
            return col.startsWith(':')
              ? col.endsWith(':')
                ? 'center'
                : 'left'
              : col.endsWith(':')
                ? 'right'
                : null;
          });
        node = { type: 'table', align, children: [], position };
        break;
      }
      case Tag.Row:
        node = { type: 'tableRow', children: [], position };
        break;
      case Tag.Cell:
        node = { type: 'tableCell', children: [], position };
        break;
      default:
        if (tag < Tag.Heading1 || tag > Tag.Heading6) return;
        node = {
          type: 'heading',
          depth: (tag - Tag.Heading1 + 1) as Heading['depth'],
          children: [],
          position,
        };
    }
    parent.children.push(node);
    if ('children' in node) stack.push(node);
  }
  return stack.length ? undefined : root;
}

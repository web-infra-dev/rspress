import type { Paragraph, Root, RootContent } from 'mdast';
import { gfmToMarkdown } from 'mdast-util-gfm';
import {
  mdxToMarkdown,
  type MdxFlowExpression,
  type MdxJsxFlowElement,
  type MdxJsxTextElement,
  type MdxjsEsm,
  type MdxTextExpression,
} from 'mdast-util-mdx';
import {
  toMarkdown,
  type Handle,
  type Options as StringifyOptions,
} from 'mdast-util-to-markdown';

/**
 * Filter rule format: [specifiers, source]
 * - specifiers: Array of component/function names to match
 * - source: Import source to match
 *
 * Example: [['Table', 'Button'], '@lynx']
 * Matches: import { Table, Button } from '@lynx'
 */
export type FilterRule = [string[], string];

export interface RemarkSplitMdxOptions {
  /**
   * Include rules for filtering imports and JSX elements
   * Format: [[specifiers, source], ...]
   *
   * @example
   * includes: [
   *   [['Table', 'Button'], '@lynx'],
   *   [['Card'], 'antd']
   * ]
   */
  includes?: FilterRule[];

  /**
   * Exclude rules for filtering imports and JSX elements
   * Takes precedence over includes
   * Format: [[specifiers, source], ...]
   *
   * @example
   * excludes: [
   *   [['LegacyTable'], '@lynx']
   * ]
   */
  excludes?: FilterRule[];
}

type JsxNode = MdxJsxFlowElement | MdxJsxTextElement;
type MdxNode = JsxNode | MdxFlowExpression | MdxTextExpression;

interface TransformContext {
  importMap: Map<string, string>;
  esmNodes: Set<MdxjsEsm>;
  options: RemarkSplitMdxOptions;
  sentinelStart: string;
  sentinelEnd: string;
}

const inlinePhrasingTypes = new Set<RootContent['type']>([
  'break',
  'delete',
  'emphasis',
  'footnoteReference',
  'image',
  'imageReference',
  'inlineCode',
  'link',
  'linkReference',
  'mdxJsxTextElement',
  'mdxTextExpression',
  'strong',
  'text',
]);

const inlineSlotConstructs = new Set([
  'phrasing',
  'listItem',
  'blockquote',
  'footnoteDefinition',
]);

// Unicode General Category P (punctuation): never escaped by safe() and never
// encoded by containerPhrasing's encodeInfo() around emphasis/strong markers.
const SENTINEL_START_CHAR = '\u2E2A';
const SENTINEL_END_CHAR = '\u2E2B';

const mdxExtension = mdxToMarkdown();
const gfmExtension = gfmToMarkdown({ tablePipeAlign: false });
const mdxJsxHandlers = mdxExtension.extensions?.find(
  ext => ext.handlers?.mdxJsxFlowElement && ext.handlers?.mdxJsxTextElement,
)?.handlers;

const baseOptions: StringifyOptions = {
  bullet: '-',
  emphasis: '_',
  fences: true,
  incrementListMarker: true,
  extensions: [mdxExtension, gfmExtension],
};

export function remarkSplitMdx(options: RemarkSplitMdxOptions = {}) {
  return (tree: Root) => {
    const { importMap, esmNodes, sentinelStart, sentinelEnd } =
      prepareTree(tree);
    const context: TransformContext = {
      importMap,
      esmNodes,
      options,
      sentinelStart,
      sentinelEnd,
    };

    const children = serializeContainer(tree.children, 'flow', context, {
      isRoot: true,
    });
    tree.children = [
      ...esmNodes,
      {
        type: 'mdxJsxFlowElement',
        name: null,
        attributes: [],
        children: children as MdxJsxFlowElement['children'],
      },
    ];
  };
}

function serializeContainer(
  children: RootContent[],
  mode: 'flow' | 'phrasing' | 'literal',
  context: TransformContext,
  options: {
    isRoot?: boolean;
    atLineStart?: boolean;
    isComponentChildren?: boolean;
  } = {},
): RootContent[] {
  if (mode === 'literal') {
    return serializeLiteral(children, context);
  }

  const normalized =
    mode === 'flow' ? normalizeFlowChildren(children) : children;
  const slots: { node: MdxNode; isInline: boolean }[] = [];
  const { sentinelStart, sentinelEnd } = context;

  const registerMdx = (
    node: MdxNode,
    parent: any,
    state: any,
    info: any,
  ): string => {
    if (isEmptyMdxExpression(node)) {
      return '';
    }
    if (
      isJsxNode(node) &&
      !shouldKeepJsxElement(node.name, context.importMap, context.options)
    ) {
      if (node.type === 'mdxJsxFlowElement' && hasInlineChildren(node)) {
        const inlineJsx: MdxJsxTextElement = {
          ...node,
          type: 'mdxJsxTextElement',
          children: node.children as MdxJsxTextElement['children'],
        };
        return mdxJsxHandlers!.mdxJsxTextElement!(
          inlineJsx,
          parent,
          state,
          info,
        );
      }
      return mdxJsxHandlers![node.type]!(node, parent, state, info);
    }

    let processed: MdxNode = node;
    if (isJsxNode(node) && node.children.length > 0) {
      const childMode =
        node.name === 'code' || node.name === 'pre'
          ? 'literal'
          : hasInlineChildren(node)
            ? 'phrasing'
            : 'flow';
      processed = {
        ...node,
        children: serializeContainer(
          node.children as RootContent[],
          childMode,
          context,
          {
            atLineStart:
              node.type === 'mdxJsxFlowElement' &&
              !state.stack.includes('phrasing'),
            isComponentChildren: isComponentName(node.name),
          },
        ),
      } as JsxNode;
    }

    const isInline =
      state.stack.some((construct: string) =>
        inlineSlotConstructs.has(construct),
      ) ||
      node.type === 'mdxJsxTextElement' ||
      node.type === 'mdxTextExpression';
    const id = slots.length;
    slots.push({
      node: isInline ? inlineNode(processed) : processed,
      isInline,
    });
    return `${sentinelStart}${id}${sentinelEnd}`;
  };

  const mdxHandler: Handle = Object.assign(
    (node: any, parent: any, state: any, info: any) =>
      registerMdx(node, parent, state, info),
    { peek: () => sentinelStart },
  );

  let serialized = '';
  toMarkdown(
    { type: 'root', children: normalized },
    {
      ...baseOptions,
      handlers: {
        mdxjsEsm: () => '',
        mdxJsxFlowElement: mdxHandler,
        mdxJsxTextElement: mdxHandler,
        mdxFlowExpression: mdxHandler,
        mdxTextExpression: mdxHandler,
        root(node, _, state, info) {
          if (mode === 'phrasing') {
            const first = node.children[0];
            const startsWithWhitespace =
              first?.type === 'text' &&
              (first.value.startsWith(' ') ||
                first.value.startsWith('\t') ||
                first.value.startsWith('\n') ||
                first.value.startsWith('\r'));
            const exit = state.enter('phrasing');
            serialized = state.containerPhrasing(node as any, {
              ...info,
              before: options.atLineStart && !startsWithWhitespace ? '\n' : '>',
              after: '<',
            });
            exit();
          } else {
            serialized = state.containerFlow(node, info);
          }
          return serialized;
        },
      },
    },
  );

  const endsWithFlowSlot =
    slots.length > 0 &&
    !slots[slots.length - 1].isInline &&
    serialized.endsWith(`${sentinelStart}${slots.length - 1}${sentinelEnd}`);
  if (
    options.isRoot &&
    serialized &&
    !serialized.endsWith('\n') &&
    !endsWithFlowSlot
  ) {
    serialized += '\n';
  }

  return splitSlots(
    serialized,
    slots,
    sentinelStart,
    sentinelEnd,
    mode === 'flow' && !!options.isComponentChildren,
  );
}

function serializeLiteral(
  children: RootContent[],
  context: TransformContext,
): RootContent[] {
  const output: RootContent[] = [];
  let text = '';
  const flush = () => {
    if (text) {
      output.push(createTextExpression(text));
      text = '';
    }
  };
  const visit = (nodes: RootContent[]) => {
    for (const node of nodes) {
      if (node.type === 'mdxjsEsm' || isEmptyMdxExpression(node)) continue;
      if (node.type === 'text') {
        text += node.value;
      } else if (node.type === 'paragraph') {
        visit(node.children);
      } else if (isMdxNode(node)) {
        flush();
        const processed =
          isJsxNode(node) && node.children.length > 0
            ? ({
                ...node,
                children: serializeLiteral(
                  node.children as RootContent[],
                  context,
                ),
              } as JsxNode)
            : node;
        output.push(inlineNode(processed));
      } else {
        const md = toMarkdown({ type: 'root', children: [node] }, baseOptions);
        text += md.endsWith('\n') ? md.slice(0, -1) : md;
      }
    }
  };
  visit(children);
  flush();
  return output;
}

// Normalize MDX-specific AST shapes so mdast-util-to-markdown sees valid flow/task structures:
// 1. Bare phrasing runs inside a flow container -> wrapped in a paragraph.
// 2. Task list items whose first child was unwrapped from a paragraph by MDX -> re-wrapped in a paragraph.
function normalizeFlowChildren(children: RootContent[]): RootContent[] {
  const result: RootContent[] = [];
  let phrasingRun: RootContent[] = [];

  const flushPhrasing = () => {
    if (!phrasingRun.length) return;
    result.push({
      type: 'paragraph',
      children: phrasingRun as Paragraph['children'],
    });
    phrasingRun = [];
  };

  for (const node of children) {
    if (node.type === 'mdxjsEsm' || isEmptyMdxExpression(node)) continue;
    if (inlinePhrasingTypes.has(node.type)) {
      phrasingRun.push(node);
      continue;
    }
    flushPhrasing();
    result.push(normalizeFlowNode(node));
  }
  flushPhrasing();
  return result;
}

function normalizeFlowNode(node: RootContent): RootContent {
  if (node.type === 'list') {
    return {
      ...node,
      children: node.children.map(item => {
        let itemChildren = normalizeFlowChildren(
          item.children as RootContent[],
        );
        if (
          typeof item.checked === 'boolean' &&
          itemChildren.length > 0 &&
          itemChildren[0].type !== 'paragraph' &&
          isMdxNode(itemChildren[0])
        ) {
          itemChildren = [
            {
              type: 'paragraph',
              children: [
                itemChildren[0] as unknown as Paragraph['children'][number],
              ],
            },
            ...itemChildren.slice(1),
          ];
        }
        return {
          ...item,
          children: itemChildren as typeof item.children,
        };
      }),
    };
  }
  if (node.type === 'blockquote' || node.type === 'footnoteDefinition') {
    return {
      ...node,
      children: normalizeFlowChildren(node.children as RootContent[]) as any,
    };
  }
  return node;
}

function isFlowSlot(slot: { node: MdxNode; isInline: boolean } | null) {
  return !slot || !slot.isInline;
}

function splitSlots(
  markdown: string,
  slots: { node: MdxNode; isInline: boolean }[],
  sentinelStart: string,
  sentinelEnd: string,
  dropBlankBetweenFlowSlots: boolean,
): RootContent[] {
  if (!slots.length) {
    return markdown ? [createTextExpression(markdown)] : [];
  }
  const output: RootContent[] = [];
  let cursor = 0;
  let prevSlot: { node: MdxNode; isInline: boolean } | null = null;

  const pushText = (
    text: string,
    nextSlot: { node: MdxNode; isInline: boolean } | null,
  ) => {
    if (!text) return;
    // Inside a component's children, whitespace between two flow-level JSX siblings is
    // formatting, not content: keeping it adds a string child, which breaks components
    // that read `child.props` (e.g. antd Collapse). Intrinsic elements and the document
    // root keep it, because there it is the markdown block separator of the output.
    if (
      dropBlankBetweenFlowSlots &&
      !text.trim() &&
      isFlowSlot(prevSlot) &&
      isFlowSlot(nextSlot)
    ) {
      return;
    }
    output.push(createTextExpression(text));
  };

  while (cursor < markdown.length) {
    const start = markdown.indexOf(sentinelStart, cursor);
    if (start === -1) {
      pushText(markdown.slice(cursor), null);
      break;
    }
    const idStart = start + sentinelStart.length;
    const end = markdown.indexOf(sentinelEnd, idStart);
    const id = Number(markdown.slice(idStart, end));
    const slot = slots[id];
    pushText(markdown.slice(cursor, start), slot);
    output.push(slot.node);
    prevSlot = slot;
    cursor = end + sentinelEnd.length;
  }

  return output;
}

function hasInlineChildren(node: JsxNode): boolean {
  return (
    node.type === 'mdxJsxTextElement' ||
    node.children.every(
      child => child.type === 'html' || inlinePhrasingTypes.has(child.type),
    )
  );
}

function inlineNode(node: MdxNode): MdxJsxTextElement {
  return {
    type: 'mdxJsxTextElement',
    name: 'span',
    attributes: [],
    data: { _mdxExplicitJsx: true } as MdxJsxTextElement['data'],
    children: [node] as MdxJsxTextElement['children'],
  };
}

function getComponentName(name: string | null): string | null {
  if (!name) return null;
  const dot = name.indexOf('.');
  return dot === -1 ? name : name.slice(0, dot);
}

function isComponentName(name: string | null): boolean {
  return !!name && /^[A-Z]/.test(name);
}

function createTextExpression(text: string): MdxTextExpression {
  const stringified = JSON.stringify(text);
  return {
    type: 'mdxTextExpression',
    value: stringified,
    data: {
      estree: {
        type: 'Program',
        body: [
          {
            type: 'ExpressionStatement',
            expression: {
              type: 'Literal',
              value: text,
              raw: stringified,
            },
          },
        ],
        sourceType: 'module',
      },
    },
  };
}

function prepareTree(tree: Root): Omit<TransformContext, 'options'> {
  const importMap = new Map<string, string>();
  const esmNodes = new Set<MdxjsEsm>();
  let maxStartRun = 0;

  const trackSentinel = (value: unknown) => {
    if (typeof value !== 'string' || !value.includes(SENTINEL_START_CHAR)) {
      return;
    }
    let run = 0;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === SENTINEL_START_CHAR) {
        run++;
        if (run > maxStartRun) maxStartRun = run;
      } else {
        run = 0;
      }
    }
  };

  const scan = (node: Root | RootContent) => {
    if (node.type === 'mdxjsEsm') {
      esmNodes.add(node);
      for (const statement of node.data?.estree?.body ?? []) {
        if (statement.type !== 'ImportDeclaration') continue;
        for (const specifier of statement.specifiers) {
          importMap.set(specifier.local.name, String(statement.source.value));
        }
      }
      return;
    }
    if ('value' in node) trackSentinel(node.value);
    if ('url' in node) trackSentinel(node.url);
    if ('title' in node) trackSentinel(node.title);
    if ('alt' in node) trackSentinel(node.alt);
    if ('label' in node) trackSentinel(node.label);
    if ('lang' in node) trackSentinel(node.lang);
    if ('meta' in node) trackSentinel(node.meta);
    if ('attributes' in node && Array.isArray(node.attributes)) {
      for (const attr of node.attributes) {
        if (attr.type === 'mdxJsxAttribute') {
          trackSentinel(
            typeof attr.value === 'string' ? attr.value : attr.value?.value,
          );
        } else if (attr.type === 'mdxJsxExpressionAttribute') {
          trackSentinel(attr.value);
        }
      }
    }
    if ('children' in node) {
      for (const child of node.children) {
        scan(child as RootContent);
      }
    }
  };
  scan(tree);

  return {
    importMap,
    esmNodes,
    sentinelStart: SENTINEL_START_CHAR.repeat(maxStartRun + 1),
    sentinelEnd: SENTINEL_END_CHAR,
  };
}

function isEmptyMdxExpression(node: Root | RootContent): boolean {
  return (
    (node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') &&
    node.data?.estree?.body.length === 0
  );
}

function isJsxNode(node: Root | RootContent): node is JsxNode {
  return node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
}

function isMdxNode(node: Root | RootContent): node is MdxNode {
  return (
    isJsxNode(node) ||
    node.type === 'mdxFlowExpression' ||
    node.type === 'mdxTextExpression'
  );
}

function shouldKeepJsxElement(
  nameField: string | null,
  importMap: Map<string, string>,
  options: RemarkSplitMdxOptions,
): boolean {
  const componentName = getComponentName(nameField);

  if (!componentName || importMap.get(componentName)?.endsWith('.mdx')) {
    return true; // Keep fragments, including imported MDX fragments
  }

  const { includes, excludes } = options;
  const importSource = importMap.get(componentName);

  if (!includes && !excludes) {
    return true;
  }

  // Excludes take precedence.
  if (excludes) {
    for (const [excludeSpecifiers, excludeSource] of excludes) {
      if (
        excludeSpecifiers.includes(componentName) &&
        (!importSource || importSource === excludeSource)
      ) {
        return false;
      }
    }
  }

  if (includes) {
    for (const [includeSpecifiers, includeSource] of includes) {
      if (
        includeSpecifiers.includes(componentName) &&
        (!importSource || importSource === includeSource)
      ) {
        return true;
      }
    }
    return false;
  }

  return true;
}

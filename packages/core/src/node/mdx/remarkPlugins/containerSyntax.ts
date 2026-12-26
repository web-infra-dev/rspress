/**
 * 🚀 This plugin is used to support container directive in unified.
 * Taking into account the compatibility of the VuePress/Docusaurus container directive, current remark plugin in unified ecosystem only supports the following syntax:
 * ::: tip {title="foo"}
 * This is a tip
 * :::
 * But the following syntax is not supported:
 * ::: tip foo
 * This is a tip
 * :::
 * In fact, the syntax is usually used in SSG Frameworks, such as VuePress/Docusaurus.
 * So the plugin is used to solve the problem and support both syntaxes in above cases.
 */
/// <reference types="mdast-util-mdx-expression" />

import type {
  BlockContent,
  Literal,
  Parent,
  PhrasingContent,
  Root,
  RootContent,
} from 'mdast';
import type { ContainerDirective } from 'mdast-util-directive';
import type { Plugin } from 'unified';
import { getNamedImportAstNode } from '../../utils';

export const DIRECTIVE_TYPES = [
  'tip',
  'note',
  'important',
  'warning',
  'caution',
  'danger',
  'info',
  'details',
] as const;
export const REGEX_BEGIN = /^\s*:::\s*(\w+)\s*(.*)?/;
export const REGEX_END = /\s*:::$/;
export const REGEX_GH_BEGIN = /^\s*\[!(\w+)\]/;
export const REGEX_GH_MARKER = /^\s*\[!\w+\][^\S\n]*\n?/;
export const TITLE_REGEX_IN_MD = /{\s*title=["']?(.+)}\s*/;
export const TITLE_REGEX_IN_MDX = /\s*title=["']?(.+)\s*/;

const CALLOUT_COMPONENT = '$$$callout$$$'; // in md, we can not add import statement, so we use a special component name to avoid conflict with user components
// const ERROR_PREFIX = '[remarkContainerSyntax]';

export type DirectiveType = (typeof DIRECTIVE_TYPES)[number];

const trimTailingQuote = (str: string) => str.replace(/['"]$/g, '');

const parseTitle = (rawTitle = '', isMDX = false) => {
  const matched = rawTitle?.match(
    isMDX ? TITLE_REGEX_IN_MDX : TITLE_REGEX_IN_MD,
  );
  return trimTailingQuote(matched?.[1] || rawTitle);
};

const getTypeName = (type: DirectiveType | string): string => {
  return type[0].toUpperCase() + type.slice(1).toLowerCase();
};

// Markdown splits inline markup into siblings of the opening text node.
// Only consume nodes on the opening line, even when the body shares its paragraph.
function splitOpeningLine(
  rawTitle: string | undefined,
  content: string,
  rest: PhrasingContent[],
) {
  if (content) {
    return {
      title: parseTitle(rawTitle),
      body: [{ type: 'text' as const, value: content }, ...rest],
    };
  }
  if (rest[0]?.type === 'mdxTextExpression') {
    return { title: parseTitle(rest[0].value, true), body: rest.slice(1) };
  }

  const end = rest.findIndex(
    child =>
      child.type === 'break' ||
      (child.type === 'text' && child.value.includes('\n')),
  );
  const title = end === -1 ? rest : rest.slice(0, end);
  const body = end === -1 ? [] : rest.slice(end + 1);
  const boundary = rest[end];
  if (boundary?.type === 'text') {
    const offset = boundary.value.indexOf('\n');
    if (offset) {
      title.push({ type: 'text', value: boundary.value.slice(0, offset) });
    }
    body.unshift({ type: 'text', value: boundary.value.slice(offset) });
  }
  if (!title.length) {
    return { title: parseTitle(rawTitle), body };
  }
  if (rawTitle) {
    title.unshift({ type: 'text', value: rawTitle });
  }
  return { title, body };
}

const createContainer = (
  type: DirectiveType | string,
  title: string | PhrasingContent[] | undefined,
  children: (BlockContent | PhrasingContent)[],
): ContainerDirective => {
  // Keep rich titles in the Markdown pipeline so links, code, etc. render
  // like other inline content. Plain titles still use the title prop.
  if (Array.isArray(title)) {
    children.unshift({
      type: 'paragraph',
      data: { hName: 'span', hProperties: { 'data-callout-title': '' } },
      children: title,
    });
  }
  const attributes = Array.isArray(title)
    ? { type }
    : { type, title: title || getTypeName(type) };
  return {
    type: 'containerDirective',
    name: CALLOUT_COMPONENT,
    attributes,
    data: {
      hName: CALLOUT_COMPONENT,
      hProperties: attributes,
    },
    children: children as BlockContent[],
  };
};

/**
 * How the transformer works:
 * 1. We get the paragraph and check if it is a container directive
 * 2. If it is, crawl the next nodes, if there is a paragraph node, we need to check if it is the end of the container directive. If not, we need to push it to the children of the container directive node.
 * 3. If we find the end of the container directive, we remove the visited node and insert the custom container directive node.
 */
function transformer(
  tree: Parent,
  warnUnknownType: (type: string | undefined) => void,
) {
  let i = 0;
  while (i < tree.children.length) {
    const node = tree.children[i];

    if ('children' in node) {
      transformer(node, warnUnknownType);
    }

    if (node.type === 'containerDirective') {
      const type = node.name as string;
      if (type === CALLOUT_COMPONENT) {
        i++;
        continue;
      }
      if (DIRECTIVE_TYPES.includes(type as DirectiveType)) {
        tree.children.splice(
          i,
          1,
          createContainer(
            type,
            node.attributes?.title ?? type.toUpperCase(),
            node.children as BlockContent[],
          ) as RootContent,
        );
      } else {
        warnUnknownType(type);
      }
    } else if (
      /**
       * Support for Github Alerts
       * > [!TIP]
       * > This is a tip
       *
       * will be transformed to:
       *
       * <div class="rspress-directive tip">
       *   <div class="rspress-directive-title">TIP</div>
       *   <div class="rspress-directive-content">
       *     <p>This is a tip</p>
       *   </div>
       * </div>
       */
      node.type === 'blockquote' &&
      node.children[0]?.type === 'paragraph' &&
      node.children[0].children?.[0] &&
      'value' in node.children[0].children[0]
    ) {
      const firstParagraph = node.children[0];
      const firstTextNode = firstParagraph.children[0] as Literal;
      const initiatorTag = firstTextNode.value;
      const match = initiatorTag.match(REGEX_GH_BEGIN);

      if (match) {
        const [, type] = match;
        if (!DIRECTIVE_TYPES.includes(type.toLowerCase() as DirectiveType)) {
          warnUnknownType(type);
          i++;
          continue;
        }
        // Strip only the `[!TYPE]` marker (and the single line break separating it
        // from the body) from the first text node, preserving the remaining body
        // content (soft line breaks and sibling phrasing nodes such as emphasis).
        firstTextNode.value = initiatorTag.replace(REGEX_GH_MARKER, '');
        // If removing the marker leaves an empty leading paragraph (the body lives
        // in subsequent block nodes), drop it; otherwise keep all children.
        const isFirstParagraphEmpty = firstParagraph.children.every(
          child => child.type === 'text' && child.value.trim() === '',
        );
        const children = (
          isFirstParagraphEmpty ? node.children.slice(1) : node.children
        ) as BlockContent[];
        const newChild = createContainer(
          type.toLowerCase(),
          type.toUpperCase(),
          children,
        );
        tree.children.splice(i, 1, newChild as RootContent);
      }
    }

    if (
      node.type !== 'paragraph' ||
      // 1. We get the paragraph and check if it is a container directive
      node.children[0].type !== 'text'
    ) {
      i++;
      continue;
    }

    const firstTextNode = node.children[0];
    const text = firstTextNode.value;
    const metaText = text.split('\n')[0];
    const content = text.slice(metaText.length);
    const match = metaText.match(REGEX_BEGIN);
    if (!match) {
      i++;
      continue;
    }
    const [, type, rawTitle] = match;
    if (!DIRECTIVE_TYPES.includes(type as DirectiveType)) {
      warnUnknownType(type);
      i++;
      continue;
    }
    const { title, body } = splitOpeningLine(
      rawTitle,
      content,
      node.children.slice(1),
    );
    const wrappedChildren: (BlockContent | PhrasingContent)[] = [];
    const last = body.at(-1);
    const closed = last?.type === 'text' && REGEX_END.test(last.value);
    if (closed) {
      const value = last.value.slice(0, -3).trimEnd();
      body.pop();
      if (value || body.length) {
        body.push({ type: 'text', value });
      }
    }
    if (body.length) {
      wrappedChildren.push({ type: 'paragraph', children: body });
    }
    if (closed) {
      const newChild = createContainer(type, title, wrappedChildren);
      tree.children.splice(i, 1, newChild as RootContent);
    } else {
      // Collect subsequent blocks through the closing marker.
      let j = i + 1;
      while (j < tree.children.length) {
        const currentParagraph = tree.children[j];
        if (currentParagraph.type !== 'paragraph') {
          wrappedChildren.push(currentParagraph as BlockContent);
          j++;
          continue;
        }
        const lastChild =
          currentParagraph.children[currentParagraph.children.length - 1];
        // The whole paragraph doesn't arrive at the end of the container directive, we collect the whole paragraph
        if (
          lastChild !== firstTextNode &&
          (lastChild.type !== 'text' || !REGEX_END.test(lastChild.value))
        ) {
          wrappedChildren.push({
            ...currentParagraph,
            children: currentParagraph.children.filter(
              child => child !== firstTextNode,
            ),
          });
          j++;
        } else {
          // 3. We find the end of the container directive
          // Then create the container directive, and remove the original paragraphs
          // Finally, we insert the new container directive and break the loop
          const lastChildText = lastChild.value;
          const matchedEndContent = lastChildText.slice(0, -3).trimEnd();
          const filteredChildren = currentParagraph.children.filter(
            child => child !== firstTextNode && child !== lastChild,
          );

          if (matchedEndContent) {
            wrappedChildren.push({
              type: 'paragraph',
              children: [
                ...filteredChildren,
                {
                  type: 'text',
                  value: matchedEndContent,
                },
              ],
            });
          } else {
            wrappedChildren.push(...filteredChildren);
          }

          const newChild = createContainer(type, title, wrappedChildren);
          tree.children.splice(i, j - i + 1, newChild as RootContent);
          break;
        }
      }
    }
    i++;
  }
}

export const remarkContainerSyntax: Plugin<[], Root> = () => {
  const unknownTypes = new Set<string>();

  const warnUnknownType = (type: string | undefined) => {
    if (!type || type === CALLOUT_COMPONENT) {
      return;
    }
    if (unknownTypes.has(type)) {
      return;
    }
    unknownTypes.add(type);
    // FIXME: add panic after remark-directive
    // const supportedTypes = DIRECTIVE_TYPES.join(', ');
    // logger.warn(
    //   `${ERROR_PREFIX} Unknown container directive type "${type}". Supported types: ${supportedTypes}`,
    // );
  };

  return tree => {
    transformer(tree, warnUnknownType);
    tree.children.unshift(
      getNamedImportAstNode(
        'Callout',
        CALLOUT_COMPONENT,
        '@rspress/core/theme',
      ),
    );
  };
};

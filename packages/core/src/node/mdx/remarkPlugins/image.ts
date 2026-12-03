import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  isDataUrl,
  isExternalUrl,
  isProduction,
  type MarkdownOptions,
  parseUrl,
} from '@rspress/shared';
import { logger } from '@rspress/shared/logger';
import { getNodeAttribute } from '@rspress/shared/node-utils';
import type { Root } from 'mdast';
import type { MdxJsxFlowElement } from 'mdast-util-mdx';
import type { MdxjsEsm } from 'mdast-util-mdxjs-esm';
import picocolors from 'picocolors';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import { PUBLIC_DIR } from '../../constants';
import { createError, getDefaultImportAstNode } from '../../utils';
import { createImageSizeLoader, type ImageSizeLoader } from './imageDimensions';

const normalizeImageUrl = (imageUrl: string): string => {
  if (
    isExternalUrl(imageUrl) ||
    isDataUrl(imageUrl) ||
    imageUrl.startsWith('/')
  ) {
    return '';
  }

  return imageUrl;
};

function checkDeadImages(
  checkDeadImages:
    boolean | { excludes: string[] | ((url: string) => boolean) },
  deadImages: Map<string, string>,
  file: VFile,
  lint?: boolean,
) {
  const errorInfos: [string, string][] = [];
  const excludes =
    typeof checkDeadImages === 'object' ? checkDeadImages.excludes : undefined;
  const excludesUrl = Array.isArray(excludes) ? new Set(excludes) : undefined;
  const excludesFn = typeof excludes === 'function' ? excludes : undefined;

  [...deadImages.entries()].forEach(([imageUrl, resolvedPath]) => {
    if (excludesUrl?.has(imageUrl)) {
      return;
    }

    if (excludesFn?.(imageUrl)) {
      return;
    }

    errorInfos.push([imageUrl, resolvedPath]);
  });

  // output error info
  if (errorInfos.length > 0) {
    const message = `Dead images found${lint ? '' : ` in ${picocolors.cyan(file.path)}`}:
${errorInfos.map(([imageUrl, resolved]) => `  ${picocolors.green(`"![..](${imageUrl})"`)} ${picocolors.gray(resolved)}`).join('\n')}`;

    if (lint) {
      file.message(message);
    } else {
      logger.error(message);

      if (isProduction()) {
        throw createError('Dead image found');
      }
    }
  }
}

export const remarkImage =
  ({
    docDirectory,
    remarkImageOptions,
    lint,
    addDependency,
    imageSizeLoader = lint
      ? undefined
      : createImageSizeLoader(remarkImageOptions?.addDimensions),
  }: {
    docDirectory: string;
    remarkImageOptions?: MarkdownOptions['image'];
    lint?: boolean;
    addDependency?: (file: string) => void;
    imageSizeLoader?: ImageSizeLoader;
  }) =>
  (tree: Root, file: VFile) => {
    const { checkDeadImages: shouldCheckDeadImages = true } =
      remarkImageOptions ?? {};
    const deadImages = new Map<string, string>();
    const images: MdxjsEsm[] = [];
    const dimensions: Promise<void>[] = [];
    const addDimensions = (
      url: string,
      localPath: string | undefined,
      apply: (width: number, height: number) => void,
    ) => {
      const size = imageSizeLoader?.get(url, localPath, addDependency);
      if (size) {
        dimensions.push(
          size.then(result => {
            if (result) {
              apply(result.width, result.height);
            }
          }),
        );
      }
    };
    const addJsxDimensions = (
      url: string,
      localPath: string | undefined,
      attributes: MdxJsxFlowElement['attributes'],
    ) => {
      addDimensions(url, localPath, (width, height) => {
        attributes.push(
          { type: 'mdxJsxAttribute', name: 'width', value: String(width) },
          { type: 'mdxJsxAttribute', name: 'height', value: String(height) },
        );
      });
    };
    const resolveImage = (url: string) => {
      if (
        (!shouldCheckDeadImages && !imageSizeLoader) ||
        isExternalUrl(url) ||
        isDataUrl(url) ||
        url.startsWith('//')
      ) {
        return;
      }
      const { url: pathname } = parseUrl(url);
      if (!pathname) {
        return;
      }
      const resolved = pathname.startsWith('/')
        ? path.join(docDirectory, PUBLIC_DIR, pathname)
        : path.resolve(file.dirname ?? docDirectory, pathname);
      if (shouldCheckDeadImages && !existsSync(resolved)) {
        deadImages.set(url, resolved);
        return;
      }
      return resolved;
    };
    const getMdxSrcAttribute = (
      tempVar: string,
    ): MdxJsxFlowElement['attributes'][number] => {
      return {
        type: 'mdxJsxAttribute',
        name: 'src',
        value: {
          type: 'mdxJsxAttributeValueExpression',
          value: tempVar,
          data: {
            estree: {
              type: 'Program',
              sourceType: 'module',
              body: [
                {
                  type: 'ExpressionStatement',
                  expression: {
                    type: 'Identifier',
                    name: tempVar,
                  },
                },
              ],
            },
          },
        },
      };
    };

    visit(tree, 'image', node => {
      const { alt, url } = node;
      if (!url) {
        return;
      }

      const localPath = resolveImage(url);
      if (lint) {
        return;
      }

      const imagePath = normalizeImageUrl(url);
      if (!imagePath) {
        if (imageSizeLoader) {
          addDimensions(url, localPath, (width, height) => {
            node.data ??= {};
            node.data.hProperties = { ...node.data.hProperties, width, height };
          });
        }
        return;
      }
      // relative path
      const tempVariableName = `image${images.length}`;

      const attributes: MdxJsxFlowElement['attributes'] = [];
      if (alt) {
        attributes.push({
          type: 'mdxJsxAttribute',
          name: 'alt',
          value: alt,
        });
      }
      attributes.push(getMdxSrcAttribute(tempVariableName));
      Object.assign(node, {
        type: 'mdxJsxFlowElement',
        name: 'img',
        children: [],
        attributes,
      });

      if (imageSizeLoader) {
        addJsxDimensions(url, localPath, attributes);
      }
      images.push(getDefaultImportAstNode(tempVariableName, imagePath));
    });

    visit(tree, node => {
      if (
        (node.type !== 'mdxJsxFlowElement' &&
          node.type !== 'mdxJsxTextElement') ||
        // get all img src
        node.name !== 'img'
      ) {
        return;
      }

      const srcAttr = getNodeAttribute(node, 'src', true);

      if (typeof srcAttr?.value !== 'string' || !srcAttr.value) {
        return;
      }

      const localPath = resolveImage(srcAttr.value);
      if (lint) {
        return;
      }
      if (
        imageSizeLoader &&
        !node.attributes.some(
          attr =>
            !('name' in attr) ||
            attr.name === 'width' ||
            attr.name === 'height',
        )
      ) {
        addJsxDimensions(srcAttr.value, localPath, node.attributes);
      }

      const imagePath = normalizeImageUrl(srcAttr.value);

      if (!imagePath) {
        return;
      }

      const tempVariableName = `image${images.length}`;

      Object.assign(srcAttr, getMdxSrcAttribute(tempVariableName));

      images.push(getDefaultImportAstNode(tempVariableName, imagePath));
    });

    tree.children.unshift(...images);

    if (shouldCheckDeadImages) {
      checkDeadImages(shouldCheckDeadImages, deadImages, file, lint);
    }
    if (dimensions.length > 0) {
      return Promise.all(dimensions).then(() => undefined);
    }
  };

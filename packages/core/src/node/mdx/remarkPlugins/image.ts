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

type ImageDimensions = { width: number; height: number };
type ImageOptions = NonNullable<MarkdownOptions['image']>;

const MAX_HEADER_BYTES = 512 * 1024;
const DEFAULT_REMOTE_TIMEOUT = 3_000;
const PROBE_CONCURRENCY = 8;

async function probeRemoteImage(
  url: URL,
  timeout: number,
): Promise<ImageDimensions> {
  const { imageSize } = await import('@fumari/image-size');
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  });
  const { body } = response;
  if (!response.ok) {
    await body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  if (!body) {
    throw new Error('Response has no image body');
  }

  let header: Uint8Array = new Uint8Array();
  let length = 0;
  for await (const chunk of body) {
    const bytes = chunk.subarray(0, MAX_HEADER_BYTES - length);
    const end = length + bytes.length;
    if (length === 0) {
      header = bytes;
    } else {
      if (end > header.length) {
        const grown = new Uint8Array(
          Math.min(MAX_HEADER_BYTES, Math.max(end, header.length * 2)),
        );
        grown.set(header.subarray(0, length));
        header = grown;
      }
      header.set(bytes, length);
    }
    length = end;

    const size = imageSize(header.subarray(0, length));
    if (size) {
      return size;
    }
    if (length === MAX_HEADER_BYTES) {
      break;
    }
  }
  throw new Error('No dimensions found in the image header');
}

export function createImageSizeLoader(options: ImageOptions['addDimensions']) {
  if (!options) {
    return undefined;
  }

  const { remote: remoteOptions, sizes } =
    typeof options === 'object' ? options : {};
  const origins = new Set(remoteOptions?.origins);
  const timeout = remoteOptions?.timeout ?? DEFAULT_REMOTE_TIMEOUT;
  const cache = new Map<string, Promise<ImageDimensions | null>>();
  const queue = new Set<() => void>();
  let active = 0;

  async function acquireSlot() {
    if (active < PROBE_CONCURRENCY) {
      active += 1;
    } else {
      await new Promise<void>(resolve => queue.add(resolve));
    }
  }

  async function probeImage(remote: URL | null, key: string) {
    await acquireSlot();
    try {
      if (remote) {
        return await probeRemoteImage(remote, timeout);
      }
      const { probe } = await import('@fumari/image-size');
      return await probe(key);
    } catch (error) {
      if (remote) {
        const detail = error instanceof Error ? error.message : String(error);
        const cause = error instanceof Error ? error.cause : undefined;
        const reason =
          cause instanceof Error ? `${detail}: ${cause.message}` : detail;
        logger.warn(
          `Could not read image dimensions for ${remote.origin}${remote.pathname}: ${reason}`,
        );
      }
      return null;
    } finally {
      const next = queue.values().next().value;
      if (next) {
        queue.delete(next);
        next();
      } else {
        active -= 1;
      }
    }
  }

  return {
    clear: () => cache.clear(),
    get(
      url: string,
      localPath: string | undefined,
      addDependency?: (file: string) => void,
    ) {
      let remote: URL | null = null;
      if (localPath) {
        addDependency?.(localPath);
      } else {
        if ((origins.size === 0 && !sizes) || !/^https?:\/\//i.test(url)) {
          return;
        }
        remote = URL.parse(url);
        if (!remote || remote.username || remote.password) {
          return;
        }
        remote.hash = '';
        const known = sizes?.[remote.href];
        if (
          known &&
          Number.isFinite(known.width) &&
          known.width > 0 &&
          Number.isFinite(known.height) &&
          known.height > 0
        ) {
          return Promise.resolve(known);
        }
        if (!origins.has(remote.origin)) {
          return;
        }
      }

      const key = remote?.href ?? localPath;
      if (!key) {
        return;
      }
      let result = cache.get(key);
      if (!result) {
        result = probeImage(remote, key);
        cache.set(key, result);
      }
      return result;
    },
  };
}

export type ImageSizeLoader = NonNullable<
  ReturnType<typeof createImageSizeLoader>
>;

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
    onImageProbeFailure,
    imageSizeLoader = lint
      ? undefined
      : createImageSizeLoader(remarkImageOptions?.addDimensions),
  }: {
    docDirectory: string;
    remarkImageOptions?: MarkdownOptions['image'];
    lint?: boolean;
    addDependency?: (file: string) => void;
    onImageProbeFailure?: () => void;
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
            } else {
              onImageProbeFailure?.();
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

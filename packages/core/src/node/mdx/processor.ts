import path from 'node:path';
import { createProcessor } from '@mdx-js/mdx';
import type { Rspack } from '@rsbuild/core';
import type { Header, UserConfig } from '@rspress/shared';
import { extractTextAndId, loadFrontMatter } from '@rspress/shared/node-utils';

import type { PluginDriver } from '../PluginDriver';
import type { RouteService } from '../route/RouteService';
import {
  applyReplaceRules,
  createError,
  escapeMarkdownHeadingIds,
  slash,
} from '../utils';
import { createMDXOptions } from './options';
import type { ImageSizeLoader } from './remarkPlugins/image';
import type { TocItem } from './remarkPlugins/toc';
import type { PageMeta } from './types';

interface CompileOptions {
  source: string;
  filepath: string;

  // assume that the below instances are singleton, it will not change.
  docDirectory: string;
  config: UserConfig | null;
  routeService: RouteService | null;
  pluginDriver: PluginDriver | null;

  addDependency?: Rspack.LoaderContext['addDependency'];
  imageSizeLoader?: ImageSizeLoader;
  onImageProbeFailure?: () => void;

  /**
   * @default false
   */
  isSsgMd?: boolean;
}

async function compile(options: CompileOptions): Promise<string> {
  const {
    source,
    filepath,
    docDirectory,
    config,
    routeService,
    pluginDriver,
    addDependency,
    imageSizeLoader,
    onImageProbeFailure,
    isSsgMd = false,
  } = options;

  const mdxOptions = await createMDXOptions({
    config,
    docDirectory,
    filepath,
    pluginDriver,
    routeService,
    addDependency,
    imageSizeLoader,
    onImageProbeFailure,
    isSsgMd,
  });
  // Separate frontmatter and content in MDX source
  const { frontmatter, emptyLinesSource } = loadFrontMatter(
    source,
    filepath,
    docDirectory,
    true,
  );

  // For loader error stack, so we use the source with frontmatter @see https://github.com/web-infra-dev/rspress/issues/2010
  const { replaceRules } = config ?? {};
  const replacedSource = applyReplaceRules(emptyLinesSource, replaceRules);

  // Support custom id like `#hello world {#custom-id}`.
  // TODO > issue: `#hello world {#custom-id}` will also be replaced.
  const preprocessedContent = escapeMarkdownHeadingIds(replacedSource);

  try {
    let pageMeta: PageMeta = {
      title: '',
      toc: [] as TocItem[],
      headingTitle: '',
    };

    const frontmatterTitle = extractTextAndId(frontmatter.title)[0];

    const compiler = createProcessor(mdxOptions);

    compiler.data('pageMeta' as any, {
      toc: [],
      title: '',
      headingTitle: '',
      frontmatter,
    });
    const vFile = await compiler.process({
      value: preprocessedContent,
      path: filepath,
    });

    const compileResult = String(vFile);
    const compilationMeta = compiler.data('pageMeta' as any) as {
      toc: Header[];
      title: string;
    };

    const headingTitle = extractTextAndId(compilationMeta.title)[0];
    pageMeta = {
      ...compilationMeta,
      title: frontmatterTitle || headingTitle,
      headingTitle,
      frontmatter,
    } as PageMeta;

    const result = `${compileResult}

MDXContent.__RSPRESS_PAGE_META = {};
MDXContent.__RSPRESS_PAGE_META["${encodeURIComponent(
      slash(path.relative(docDirectory, filepath)),
    )}"] = ${JSON.stringify(pageMeta)};
`;
    return result;
  } catch (e: unknown) {
    if (e instanceof Error) {
      throw e;
    }
    throw createError(`MDX compile error: ${e} in ${filepath}`);
  }
}

const cache = new Map<
  string,
  {
    promise: Promise<string>;
    dependencies: Set<string>;
    imageProbeFailed: boolean;
  }
>();

async function compileWithCrossCompilerCache(
  options: CompileOptions,
): Promise<string> {
  const filepath = options.filepath;
  const task = cache.get(filepath);
  if (task) {
    // only for web and node, one write and one read
    // free the memory after one read
    cache.delete(filepath);
    const result = await task.promise;
    for (const dependency of task.dependencies) {
      options.addDependency?.(dependency);
    }
    if (task.imageProbeFailed) {
      options.onImageProbeFailure?.();
    }
    return result;
  }

  const dependencies = new Set<string>();
  let imageProbeFailed = false;
  const promise = compile({
    ...options,
    addDependency: dependency => {
      dependencies.add(dependency);
      options.addDependency?.(dependency);
    },
    onImageProbeFailure: () => {
      imageProbeFailed = true;
      options.onImageProbeFailure?.();
    },
  });
  cache.set(filepath, {
    promise,
    dependencies,
    get imageProbeFailed() {
      return imageProbeFailed;
    },
  });
  return promise;
}

export { compile, compileWithCrossCompilerCache };

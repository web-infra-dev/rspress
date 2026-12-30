import path from 'node:path';
import { nodeTypes, type ProcessorOptions } from '@mdx-js/mdx';
import type { Rspack } from '@rsbuild/core';
import type { UserConfig } from '@rspress/shared';
import rehypeShiki from '@shikijs/rehype';
import rehypeExternalLinks from 'rehype-external-links';
import rehypeRaw from 'rehype-raw';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkCjkFriendlyGfmStrikethrough from 'remark-cjk-friendly-gfm-strikethrough';
import remarkGFM from 'remark-gfm';
import type { PluggableList } from 'unified';
import type { PluginDriver } from '../PluginDriver';
import type { RouteService } from '../route/RouteService';
import { remarkSplitMdx } from '../ssg-md/remarkSplitMdx';
import { nativeMdx } from './nativeMdx';
import { recmaCodeBlockIcon } from './recmaPlugins/codeBlockIcon';
import { rehypeCodeMeta } from './rehypePlugins/codeMeta';
import { rehypeHeaderAnchor } from './rehypePlugins/headerAnchor';
import { createRehypeShikiOptions } from './rehypePlugins/shiki';
import { remarkBuiltin } from './remarkPlugins/builtin';
import { remarkContainerSyntax } from './remarkPlugins/containerSyntax';
import { remarkFileCodeBlock } from './remarkPlugins/fileCodeBlock';
import { type ImageSizeLoader, remarkImage } from './remarkPlugins/image';
import { remarkLink } from './remarkPlugins/link';
import { remarkToc } from './remarkPlugins/toc';
import { swcMdx } from './swcMdx';

export async function createMDXOptions(options: {
  docDirectory: string;
  filepath: string;
  config: UserConfig | null;
  routeService: RouteService | null;
  pluginDriver: PluginDriver | null;
  addDependency?: Rspack.LoaderContext['addDependency'];
  imageSizeLoader?: ImageSizeLoader;
  onImageProbeFailure?: () => void;
  isSsgMd?: boolean;
}): Promise<ProcessorOptions> {
  const {
    docDirectory,
    config,
    routeService,
    filepath,
    pluginDriver,
    addDependency,
    imageSizeLoader,
    onImageProbeFailure,
    isSsgMd = false,
  } = options;
  const remarkLinkOptions = config?.markdown?.link;
  const format = path.extname(filepath).slice(1) as 'mdx' | 'md';
  const {
    remarkPlugins: remarkPluginsFromConfig = [],
    rehypePlugins: rehypePluginsFromConfig = [],
    globalComponents: globalComponentsFromConfig = [],
    showLineNumbers = false,
    defaultWrapCode = false,
    defaultCodeOverflow,
    shiki,
    cjkFriendlyEmphasis = true,
  } = config?.markdown || {};
  const rspressPlugins = pluginDriver?.getPlugins() ?? [];
  const remarkPluginsFromPlugins = rspressPlugins.flatMap(
    plugin => plugin.markdown?.remarkPlugins || [],
  ) as PluggableList;
  const rehypePluginsFromPlugins = rspressPlugins.flatMap(
    plugin => plugin.markdown?.rehypePlugins || [],
  ) as PluggableList;
  const globalComponents = [
    ...rspressPlugins.flatMap(
      plugin => plugin.markdown?.globalComponents || [],
    ),
    ...globalComponentsFromConfig,
  ];

  return {
    providerImportSource: '@mdx-js/react',
    format,
    remarkPlugins: [
      format === 'mdx' && swcMdx,
      remarkGFM,
      cjkFriendlyEmphasis && remarkCjkFriendly,
      cjkFriendlyEmphasis && remarkCjkFriendlyGfmStrikethrough,
      format === 'mdx' && cjkFriendlyEmphasis && nativeMdx,
      [
        remarkToc,
        {
          routeService,
          fallbackHeadingTitle: config?.themeConfig?.fallbackHeadingTitle,
        },
      ],
      !isSsgMd && remarkContainerSyntax,
      [remarkFileCodeBlock, { filepath, docDirectory, addDependency }],
      [
        remarkLink,
        isSsgMd
          ? {
              cleanUrls: '.md',
              root: docDirectory,
              routeService,
              remarkLinkOptions: {
                checkDeadLinks: false,
                checkAnchors: false,
                autoPrefix: true,
              },
              __base: config?.base,
              __siteOrigin: config?.siteOrigin,
            }
          : {
              // we do cleanUrls in runtime side
              cleanUrls: false,
              root: docDirectory,
              routeService,
              remarkLinkOptions,
            },
      ],
      [
        remarkImage,
        isSsgMd
          ? {
              docDirectory,
              remarkImageOptions: {
                checkDeadImages: false,
              },
            }
          : {
              docDirectory,
              remarkImageOptions: config?.markdown?.image,
              addDependency,
              imageSizeLoader,
              onImageProbeFailure,
            },
      ],
      isSsgMd && [
        remarkSplitMdx,
        typeof config?.llms === 'object'
          ? config.llms.remarkSplitMdxOptions
          : undefined,
      ],
      globalComponents.length && [
        remarkBuiltin,
        {
          globalComponents,
        },
      ],
      ...(isSsgMd
        ? []
        : [...remarkPluginsFromConfig, ...remarkPluginsFromPlugins]),
    ].filter(Boolean) as PluggableList,
    ...(isSsgMd
      ? {}
      : {
          rehypePlugins: [
            rehypeHeaderAnchor,
            ...(format === 'md'
              ? [
                  // make the code node compatible with `rehype-raw` which will remove `node.data` unconditionally
                  rehypeCodeMeta,
                  // why adding rehype-raw?
                  // This is what permits to embed HTML elements with format 'md'
                  // See https://github.com/facebook/docusaurus/pull/8960
                  // See https://github.com/mdx-js/mdx/pull/2295#issuecomment-1540085960
                  [rehypeRaw, { passThrough: nodeTypes }],
                ]
              : []),
            [
              rehypeShiki,
              createRehypeShikiOptions(
                showLineNumbers,
                defaultWrapCode,
                defaultCodeOverflow,
                shiki,
              ),
            ],
            [
              rehypeExternalLinks,
              {
                target: '_blank',
                rel: 'noopener noreferrer',
              },
            ],
            ...rehypePluginsFromConfig,
            ...rehypePluginsFromPlugins,
          ] as PluggableList,
          recmaPlugins: [recmaCodeBlockIcon],
        }),
  };
}

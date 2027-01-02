import fs from 'node:fs/promises';
import path from 'node:path';
import { pluginSass } from '@rsbuild/plugin-sass';
import { RsdoctorRspackPlugin } from '@rsdoctor/core';
import { defineConfig } from '@rspress/core';
import { transformerCompatibleMetaHighlight } from '@rspress/core/shiki-transformers';
import { pluginAlgolia } from '@rspress/plugin-algolia';
import { pluginPlayground } from '@rspress/plugin-playground';
import { pluginPreview } from '@rspress/plugin-preview';
import { pluginTwoslash } from '@rspress/plugin-twoslash';
import { pluginGoogleAnalytics } from 'rsbuild-plugin-google-analytics';
import { pluginOpenGraph } from 'rsbuild-plugin-open-graph';
import pluginFileTree from 'rspress-plugin-file-tree';
import pluginOg from 'rspress-plugin-og';
import { imageSizes } from './imageSizes';
import { pluginThemePreview } from './theme/presets/build/pluginThemePreview';
import ruixenMeta from './themes/ruixen/meta';
import mintMeta from './themes/mint/meta';
import sequoiaMeta from './themes/sequoia/meta';

// import { pluginFontOpenSans } from 'rspress-plugin-font-open-sans';

const siteOrigin = 'https://rspress.rs';

const commonRsdoctorConfig = {
  disableClientServer: true,
  output: {
    mode: 'brief' as const,
    options: {
      type: ['json'] as ('json' | 'html')[],
    },
  },
};

const getRsdoctorReportType = (environmentName?: string) => {
  switch (environmentName) {
    case 'node':
      return 'html';
    case 'node_md':
      return 'md';
    case 'web':
      return 'js';
    default:
      return environmentName ?? 'unknown';
  }
};

export default defineConfig({
  title: 'Rspress',
  description: 'Rsbuild based static site generator',
  siteOrigin,
  lang: 'en',
  logo: 'https://assets.rspack.rs/rspress/rspress-logo.svg',
  logoText: 'Rspress',
  icon: 'https://assets.rspack.rs/rspress/rspress-logo.svg',
  locales: [
    {
      lang: 'zh',
      label: '中文',
    },
    {
      lang: 'en',
      label: 'English',
    },
    {
      lang: 'ar',
      label: 'العربية',
      description: 'مولّد مواقع ثابتة مبني على Rsbuild',
    },
  ],
  markdown: {
    image: {
      addDimensions: { sizes: imageSizes },
    },
    shiki: {
      // "markdown" and "mdx" can contain any language, so it does not support lazy loading for now
      // @see https://github.com/shikijs/shiki/issues/853#issuecomment-2507237577
      langs: [
        'markdown',
        'mdx',
        'tsx',
        'json',
        'bash',
        'yaml',
        'ts',
        'js',
        'css',
        'html',
      ],
      transformers: [transformerCompatibleMetaHighlight()],
    },
    link: {
      checkDeadLinks: {
        excludes: ['/og-image.png', '/llms-full.txt'],
      },
    },
  },
  plugins: [
    pluginPreview({
      previewLanguages: ['tsx', 'jsx', 'mdx'],
      iframeOptions: {
        devPort: 7778,
      },
    }),
    pluginPlayground(),
    pluginTwoslash(),
    // pluginFontOpenSans(), // removed this line for Rspress preview
    pluginAlgolia({
      verificationContent: '8F5BFE50E65777F1',
    }),
    pluginFileTree(),
    pluginOg({
      domain: siteOrigin,
      maxTitleSizePerLine: 20,
      async resvgOptions() {
        // fetch font files to og-fonts
        const fontDir = path.join(import.meta.dirname, './og-fonts');
        const fontFile = path.join(fontDir, 'wqy-microhei.ttc');
        const fontUrl =
          'https://raw.githubusercontent.com/SoonIter/fonts-wqy-microhei/cd82defe33ec0e86e628329f1b63049ef562c8e5/wqy-microhei.ttc';

        try {
          await fs.access(fontFile);
        } catch {
          await fs.mkdir(fontDir, { recursive: true });

          const res = await fetch(fontUrl, { redirect: 'follow' });
          if (!res.ok) {
            throw new Error(
              `Failed to download font: ${res.status} ${res.statusText}`,
            );
          }

          const arrayBuffer = await res.arrayBuffer();
          await fs.writeFile(fontFile, Buffer.from(arrayBuffer));
        }

        return {
          font: {
            loadSystemFonts: false,
            fontFiles: [fontFile],
          },
        };
      },
    }),
  ],
  builderConfig: {
    output: {
      module: true,
    },
    splitChunks: {
      cacheGroups: {
        // Avoid duplicating the global FileTree component in route chunks.
        fileTree: {
          chunks: 'async',
          enforce: true,
          name: 'file-tree',
          test: /rspress-plugin-file-tree/,
        },
      },
    },
    plugins: [
      pluginSass(),
      pluginThemePreview([
        {
          id: ruixenMeta.id,
          directory: path.join(import.meta.dirname, 'themes/ruixen'),
        },
        {
          id: mintMeta.id,
          directory: path.join(import.meta.dirname, 'themes/mint'),
        },
        {
          id: sequoiaMeta.id,
          directory: path.join(import.meta.dirname, 'themes/sequoia'),
        },
      ]),
      pluginGoogleAnalytics({ id: 'G-66B2Z6KG0J', scriptLoading: 'defer' }),
      pluginOpenGraph({
        url: siteOrigin,
        description: 'Rsbuild based static site generator',
        twitter: {
          site: '@rspack_dev',
          card: 'summary_large_image',
        },
      }),
    ],
    tools: {
      rspack: config => {
        if (process.env.RSDOCTOR) {
          config.plugins?.push(
            new RsdoctorRspackPlugin({
              ...commonRsdoctorConfig,
              output: {
                ...commonRsdoctorConfig.output,
                reportDir: `./doc_build/diff-rsdoctor/website_${getRsdoctorReportType(config.name)}`,
              },
            }),
          );
        }
        return config;
      },
    },
  },
  route: {
    exclude: ['**/fragments/**', 'components/**'],
  },
  themeConfig: {
    lastUpdated: process.env.NODE_ENV === 'production',
    footer: {
      message: '© 2023-present ByteDance Inc.',
    },
    editLink: {
      docRepoBaseUrl:
        'https://github.com/web-infra-dev/rspress/tree/main/website/docs',
    },
    socialLinks: [
      {
        icon: 'github',
        mode: 'github-stars',
        content: 'https://github.com/web-infra-dev/rspress',
      },
      {
        icon: 'npm',
        mode: 'link',
        content: 'https://www.npmjs.com/package/@rspress/core',
      },
      {
        icon: 'discord',
        mode: 'link',
        content: 'https://discord.gg/mkVw5zPAtf',
      },
      {
        icon: 'x',
        mode: 'link',
        content: 'https://x.com/rspack_dev',
      },
    ],
  },
  languageParity: {
    enabled: false,
    include: [],
    exclude: [],
  },
  // FIXME: DataCloneError: pluginOg requires function clone between main thread and worker thread
  // ssg: {
  //   experimentalWorker: true,
  // },
});

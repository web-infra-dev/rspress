import type { loadConfig, RsbuildConfig } from '@rsbuild/core';
import type { RehypeShikiOptions } from '@shikijs/rehype';
import type { ZoomOptions } from 'medium-zoom';
import type { ComponentType, ReactElement } from 'react';
import type { PluggableList } from 'unified';
import type { AdditionalPage, RspressPlugin } from './Plugin';
import type {
  ThemeConfig as DefaultThemeConfig,
  NormalizedThemeConfig as NormalizedDefaultThemeConfig,
} from './theme';
import type { I18nText } from './theme/i18nText';
import type { SitemapOptions } from './sitemap';

export type { SitemapOptions } from './sitemap';

// #region theme
export type { I18nText } from './theme/i18nText';
export type {
  DarkMode,
  EditLink,
  Footer,
  LastUpdated,
  LastUpdatedAuthor,
  LlmsUI,
  LlmsViewOption,
  NormalizedDarkMode,
  NormalizedLastUpdated,
  NormalizedLocales,
  NormalizedThemeConfig,
  ThemeConfig,
} from './theme/index';
export type { LocaleConfig } from './theme/locale';
export type {
  Nav,
  NavItem,
  NavItemWithChildren,
  NavItemWithLink,
  NavItemWithLinkAndChildren,
} from './theme/nav';
export type {
  NormalizedSidebar,
  NormalizedSidebarGroup,
  Sidebar,
  SidebarData,
  SidebarDivider,
  SidebarGroup,
  SidebarItem,
  SidebarSectionHeader,
} from './theme/sidebar';
export type { SocialLink } from './theme/socialLink';
export type { DefaultThemeConfig, NormalizedDefaultThemeConfig };
// #endregion

export type { AdditionalPage, RspressPlugin, RspressPlugin as Plugin };

export type Preset = 'default' | 'headless';

export interface Route {
  path: string;
  element: ReactElement;
  filePath: string;
  preload: () => Promise<PageModule<ComponentType<unknown>>>;
  lang: string;
}

// #region RemarkSplitMdxOptions
/**
 * Filter rule format: [specifiers, source]
 * - specifiers: Array of component/function names to match
 * - source: Import source to match
 *
 * Example: [['Table', 'Button'], '@lynx']
 * Matches: import { Table, Button } from '@lynx'
 */
type FilterRule = [string[], string];

interface RemarkSplitMdxOptions {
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
// #endregion

export interface LlmsTxtPage {
  /**
   * The route path of the page.
   */
  routePath: string;
  /**
   * The URL of the generated Markdown file.
   */
  link: string;
  /**
   * The title of the page.
   */
  title: string;
  /**
   * The description of the page.
   */
  description?: string;
  /**
   * The frontmatter of the page.
   */
  frontmatter: FrontMatterMeta;
  /**
   * The language of the page.
   */
  lang: string;
  /**
   * The version of the page.
   */
  version: string;
}

export interface LlmsTxtSection {
  /**
   * The title of the section, derived from navigation.
   */
  title: string;
  /**
   * Pages in navigation and sidebar order.
   */
  pages: LlmsTxtPage[];
}

export interface LlmsTxtContext {
  /**
   * The site title.
   */
  title: string | undefined;
  /**
   * The site description.
   */
  description: string | undefined;
  /**
   * The language of the generated llms.txt.
   */
  lang: string;
  /**
   * The version of the generated llms.txt.
   */
  version: string;
  /**
   * The configured base path.
   */
  base: string;
  /**
   * The configured site origin.
   */
  siteOrigin: string | undefined;
  /**
   * Page sections in navigation order.
   */
  sections: LlmsTxtSection[];
}

export type LlmsTxtRenderer = (
  context: LlmsTxtContext,
) => string | Promise<string>;

export interface RouteMeta {
  routePath: string;
  /**
   * Route path without language and version prefixes.
   */
  pureRoutePath: string;
  /** Native absolute file system path. */
  absolutePath: string;
  relativePath: string;
  pageName: string;
  lang: string;
  version: string;
}

export interface ReplaceRule {
  search: string | RegExp;
  replace: string;
}

export interface Header {
  id: string;
  text: string;
  depth: number;
  charIndex: number;
}

// The general i18n config, which is not related to the theme.
export interface Locale {
  lang: string;
  label: string;
  title?: string;
  description?: string;
}

export interface UserConfig {
  /**
   * Style preset of Rspress.
   * - `'default'`: built-in default theme styles
   * - `'headless'`: minimal structural and functional styles without opinionated visual skin or global CSS reset
   * @default 'default'
   */
  preset?: Preset;
  /**
   * The root directory of the site.
   * @default 'docs'
   */
  root?: string;
  /**
   * Path to the logo file in nav bar. The object form can also provide the
   * image's intrinsic dimensions to avoid layout shifts.
   * @default ''
   */
  logo?:
    | string
    | {
        dark: string;
        light: string;
        width?: number;
        height?: number;
      };
  /**
   * The text of the logo in nav bar.
   * @default ''
   */
  logoText?: string;
  /**
   * Custom link for the logo.
   * @default '/${lang}/'
   */
  logoHref?: string;
  /**
   * Base path of the site.
   * @default '/'
   */
  base?: string;
  /**
   * Origin of the site, such as `https://example.com`.
   */
  siteOrigin?: string;
  /**
   * Generate sitemap.xml during production builds.
   * @default true
   */
  sitemap?: boolean | SitemapOptions;
  /**
   * Path to html icon file.
   * @default ''
   */
  icon?: string | URL;
  /**
   * Default language of the site.
   * @default 'en'
   */
  lang?: string;
  /**
   * Title of the site.
   * @default 'Rspress'
   */
  title?: string;
  /**
   * Description of the site.
   * @default ''
   */
  description?: string;
  /**
   * Head tags.
   */
  head?: (
    | string
    | [string, Record<string, string>]
    | ((
        route: RouteMeta,
      ) => string | [string, Record<string, string>] | undefined)
  )[];
  /**
   * I18n config of the site.
   */
  locales?: Locale[];
  /**
   * The i18n text data source path. Default is `i18n.json` in cwd.
   * @default path.join(process.cwd(), 'i18n.json')
   */
  i18nSourcePath?: string;
  /**
   * The i18n text data.
   * @default {}
   */
  i18nSource?:
    | (I18nText & Record<string, Record<string, string>>)
    | ((
        value: Record<string, Record<string, string>>,
      ) =>
        | Record<string, Record<string, string>>
        | Promise<Record<string, Record<string, string>>>);
  /**
   * Theme config.
   */
  themeConfig?: DefaultThemeConfig;
  /**
   * Rsbuild Configuration
   */
  builderConfig?: RsbuildConfig;
  /**
   * The custom config of vite-plugin-route
   */
  route?: RouteOptions;
  /**
   * The custom config of markdown compile
   */
  markdown?: MarkdownOptions;
  /**
   * Doc plugins
   */
  plugins?: RspressPlugin[];
  /**
   * Replace rule, will replace the content of the page.
   * @default []
   */
  replaceRules?: ReplaceRule[];
  /**
   * Output directory
   * @default 'doc_build'
   */
  outDir?: string;
  /**
   * User side custom theme directory
   * @default path.join(process.cwd(), 'theme')
   */
  themeDir?: string;
  /**
   * Global components
   * @default []
   */
  globalUIComponents?: (string | [string, object])[];
  /**
   * Global styles, is a Absolute path
   */
  globalStyles?: string;
  /**
   * Search options
   */
  search?: SearchOptions;
  /**
   * Whether to prerender page content into HTML at build time (SSG).
   * Set to `false` to generate HTML shells for client-side rendering instead.
   * This does not disable SSG-MD or llms.txt generation, which are controlled
   * independently by `llms`.
   * @default true
   */
  ssg?:
    | boolean
    | {
        /**
         * After enabled, you can use worker to accelerate the SSG process and reduce memory usage. It is suitable for large document sites and is based on [tinypool](https://github.com/tinylibs/tinypool).
         * @default false
         */
        experimentalWorker?: boolean;
        /**
         * After enabled, some pages will not be rendered by SSG, and they will directly use html under CSR. This is suitable for SSG errors in large document sites bypassing a small number of pages. It is not recommended to enable this option actively.
         * Only affects SSG, not SSG-MD. If excluded pages are not SSR-compatible,
         * fix their SSR compatibility or set `llms: false` to disable SSG-MD.
         * @default []
         */
        experimentalExcludeRoutePaths?: (string | RegExp)[];
      };

  /**
   * Whether to render pages to Markdown (SSG-MD) and generate llms.txt and
   * llms-full.txt at build time.
   * Independent of `ssg`: these files are still generated when `ssg: false`.
   * Set to `false` to disable these outputs without affecting SSG.
   * @default true
   */
  llms?:
    | boolean
    | {
        /**
         * Customize the content of generated llms.txt files.
         * @experimental
         */
        llmsTxt?: LlmsTxtRenderer;
        /**
         * @experimental
         */
        remarkSplitMdxOptions?: RemarkSplitMdxOptions;
      };
  /**
   * Expose built-in documentation tools through the browser WebMCP API.
   * Markdown tools require `llms: true` in production.
   * @default true
   * @experimental
   */
  webMcp?: boolean | { exposedTo?: string[] };
  /**
   * Whether to enable medium-zoom
   * @default true
   */
  mediumZoom?:
    | boolean
    | {
        selector?: string;
        options?: ZoomOptions;
      };
  /**
   * Multi version config
   */
  multiVersion?: {
    /**
     * The default version
     */
    default?: string;
    /**
     * The version list, such as ['v1', 'v2']
     */
    versions: string[];
  };
  /**
   * Language parity checking config
   */
  languageParity?: {
    /**
     * Whether to enable language parity checking
     * @default false
     */
    enabled?: boolean;
    /**
     * Directories to include in the parity check
     * @default []
     */
    include?: string[];
    /**
     * Directories to exclude from the parity check
     * @default []
     */
    exclude?: string[];
  };
}

type RemoveUnderscoreProps<T> = {
  [K in keyof T as K extends `_${string}` ? never : K]: T[K];
};

export type BaseRuntimePageInfo = Omit<
  RemoveUnderscoreProps<PageIndexInfo>,
  'id' | 'content' | 'domain'
>;

export interface PageData {
  pages: BaseRuntimePageInfo[];
}

export interface PageDataLegacy {
  siteData: SiteData & { pages: BaseRuntimePageInfo[] };
  page: BaseRuntimePageInfo & {
    headingTitle?: string;
    pagePath: string;
    lastUpdatedTime?: string;
    lastUpdatedAuthor?: string;
    description?: string;
    pageType: PageType;
    [key: string]: unknown;
  };
}

export interface SiteData {
  base: string;
  siteOrigin: string;
  lang: string;
  route: RouteOptions;
  locales: { lang: string; label: string }[];
  title: string;
  description: string;
  icon: string;
  themeConfig: NormalizedDefaultThemeConfig;
  logo:
    | string
    | {
        dark: string;
        light: string;
        width?: number;
        height?: number;
      };
  logoText: string;
  logoHref: string;
  search: SearchOptions;
  markdown: {
    showLineNumbers: boolean;
    defaultWrapCode: boolean;
    shiki: Partial<RehypeShikiOptions>;
  };
  multiVersion: {
    default: string;
    versions: string[];
  };
}

/**
 * @description search-index.json file
 * "_foo" is the private field that won't be written to search-index.json file
 * and should not be used in the runtime (usePageData).
 */
export interface PageIndexInfo {
  // can be used as id
  routePath: string;

  title: string;
  toc: Header[];
  content: string;
  description?: string;
  _flattenContent?: string;
  frontmatter: FrontMatterMeta;
  lang: string;
  version: string;
  _filepath: string;
  _relativePath: string;
}

export type RemotePageInfo = PageIndexInfo & {
  _matchesPosition: {
    content: {
      start: number;
      length: number;
    }[];
  };
};

export interface Hero {
  badge?: string | { text: string; link?: string };
  name?: string;
  text?: string;
  tagline?: string;
  image?: {
    src?: string | { dark: string; light: string };
    alt?: string;
    /**
     * `srcset` and `sizes` are attributes of `<img>` tag. Please refer to https://mdn.io/srcset for the usage.
     * When the value is an array, rspress will join array members with commas.
     **/
    sizes?: string | string[];
    srcset?: string | string[];
  };
  actions?: {
    text: string;
    link: string;
    theme: 'brand' | 'alt';
  }[];
}

export interface Feature {
  /**
   * Feature icon, supports:
   * - Emoji: '🚀'
   * - HTML string: '<span class="icon">...</span>'
   * - SVG string: '<svg>...</svg>'
   * - Image URL: '/icons/feature.svg' or 'https://example.com/icon.png'
   */
  icon: string;
  title: string;
  details: string;
  span?: number;
  link?: string;
}

export interface PageModule<T extends ComponentType<unknown>> {
  default: T;
  frontmatter?: FrontMatterMeta;
  content?: string;
  [key: string]: unknown;
}

export type PageType = 'home' | 'doc' | 'doc-wide' | 'custom' | '404' | 'blank';

export interface FrontMatterMeta {
  title?: string;
  description?: string;
  overview?: boolean;
  pageType?: PageType;
  features?: Feature[];
  hero?: Hero;
  icon?: string;
  tag?: string;

  // ui
  navbar?: boolean;
  sidebar?: boolean | 'placeholder';
  outline?: boolean;
  footer?: boolean;

  lineNumbers?: boolean;
  overviewHeaders?: number[];
  titleSuffix?: string;
  head?: [string, Record<string, string>][];
  context?: string;
  // set to false to exclude the page from the built-in search index
  search?: boolean;
  [key: string]: unknown;
}

export interface RouteOptions {
  /**
   * The extension name of the filepath that will be converted to a route
   * @default ['.js', '.jsx', '.ts', '.tsx', '.md', '.mdx']
   */
  extensions?: string[];
  /**
   * Include extra files from being converted to routes
   * @default []
   */
  include?: string[];
  /**
   * Exclude files from being converted to routes
   * @default []
   */
  exclude?: string[];
  /**
   * Exclude convention files from being converted to routes
   * @default ['**\/_[^_]*']
   */
  excludeConvention?: string[];
  /**
   * use links without .html files
   * @default true
   */
  cleanUrls?: boolean;
  /**
   * Normalize non-canonical browser URLs to the format selected by `cleanUrls`
   * with the History API.
   *
   * When `cleanUrls` is enabled, regular page routes omit the trailing slash
   * while directory index routes retain it. Otherwise, routes use `.html`
   * URLs. This client-side fallback does not replace server-side 301/308
   * redirects.
   * @default true
   */
  cleanUrlsRedirect?: boolean;
  /**
   * How to redirect visitors based on their browser language or saved locale.
   * @default 'auto'
   */
  localeRedirect?: 'auto' | 'never' | 'only-default-lang';
  /**
   * Enable concurrent, optimized routing for internal links rendered by
   * Rspress' default Link component.
   * @default true
   */
  useTransitions?: boolean;
  /**
   * Whether to enable prefetching for matching internal routes from Rspress'
   * default Link component.
   * @default true
   */
  prefetchLink?: boolean;
}

export interface SearchHooks {
  /**
   * The search hook function path. The corresponding file should export a function named `onSearch`.
   */
  searchHooks?: string;
}

export type LocalSearchOptions = SearchHooks & {
  mode?: 'local';
  /**
   * Whether to generate separate search index for each version
   * @default true
   */
  versioned?: boolean;
  /**
   * If enabled, the search index will include code block content, which allows users to search code blocks.
   * @default true
   */
  codeBlocks?: boolean;
};

export type SearchOptions = LocalSearchOptions | false;

export type RemarkLinkOptions = {
  /**
   * Whether to enable check dead links
   * @default true
   */
  checkDeadLinks?:
    boolean | { excludes: string[] | ((url: string) => boolean) };
  /**
   * Whether to enable dead anchor checks
   * @default true
   */
  checkAnchors?: boolean | { excludes: string[] | ((url: string) => boolean) };
  /**
   * [](/v3/zh/guide) [](/zh/guide) [](/guide) will be regarded as the same [](/v3/zh/guide) according to the directory.
   * @default true
   */
  autoPrefix?: boolean;
};

export type RemarkImageOptions = {
  /**
   * Add intrinsic width and height to images with a static source.
   * Remote images are only probed from the specified origins.
   * @default false
   */
  addDimensions?:
    | boolean
    | {
        remote?: {
          /** Trusted origins (scheme, hostname, and optional port). */
          origins: string[];
          /**
           * Per-request timeout in milliseconds.
           * @default 3000
           */
          timeout?: number;
        };
        /** Known dimensions by absolute image URL, used without a network request. */
        sizes?: Record<string, { width: number; height: number }>;
      };
  /**
   * Whether to enable check dead images
   * @default true
   */
  checkDeadImages?:
    boolean | { excludes: string[] | ((url: string) => boolean) };
};

export interface MarkdownOptions {
  /**
   * @default []
   */
  remarkPlugins?: PluggableList;
  /**
   * @default []
   */
  rehypePlugins?: PluggableList;
  /**
   * @default { checkDeadLinks: true, checkAnchors: true, autoPrefix: true }
   */
  link?: RemarkLinkOptions;
  /**
   * @default { checkDeadImages: true }
   */
  image?: RemarkImageOptions;
  /**
   * @default false
   */
  showLineNumbers?: boolean;
  /**
   * Whether to wrap code by default
   * @default false
   */
  defaultWrapCode?: boolean;
  /**
   * Default code block overflow behavior when content exceeds the specified height.
   */
  defaultCodeOverflow?: {
    /**
     * Height threshold in pixels. When not set, no overflow behavior is applied.
     */
    height?: number;
    /**
     * How to handle code blocks exceeding the height.
     * - `scroll`: fixed height with scrollbar
     * - `fold`: collapsible with expand button
     * @default 'scroll'
     */
    behavior?: 'fold' | 'scroll';
  };
  /**
   * Register global components in mdx files
   * @default []
   */
  globalComponents?: string[];
  /**
   * @type import('@shikijs/rehype').RehypeShikiOptions
   */
  shiki?: Partial<RehypeShikiOptions>;

  /**
   * Speed up build time by caching mdx parsing result in `rspress build`
   * @default true
   */
  crossCompilerCache?: boolean;
  /**
   * Whether to automatically extract a description from the markdown content,
   * typically from the first paragraph, for use in page metadata or previews.
   * @default true
   */
  extractDescription?: boolean;
  /**
   * Whether to enable CJK-friendly emphasis and strikethrough handling.
   * This fixes a CommonMark specification issue where emphasis/strong and strikethrough markers (`*`, `**`, `~~`)
   * are not recognized correctly when CJK characters are adjacent.
   * @default true
   * @see {@link https://github.com/tats-u/markdown-cjk-friendly}
   */
  cjkFriendlyEmphasis?: boolean;
}

export type Config =
  | UserConfig
  | Promise<UserConfig>
  | ((
      ...args: Parameters<typeof loadConfig>
    ) => UserConfig | Promise<UserConfig>);

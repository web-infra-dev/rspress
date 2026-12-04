import type { LocaleConfig } from './locale';
import type { NavItem } from './nav';
import type { NormalizedSidebar, Sidebar } from './sidebar';
import type { SocialLink } from './socialLink';

/**
 * Built-in option item for LlmsViewOptions configured through
 * `rspress.config.ts`.
 */
export type LlmsViewOption =
  'markdownLink' | 'viewMarkdown' | 'chatgpt' | 'claude';

/**
 * Configuration for LLMS UI components displayed below H1 headers or in the
 * outline sidebar. When enabled, the copy and view options UI will be added
 * automatically without requiring custom getCustomMDXComponent.
 * @default false
 */
export type LlmsUI =
  | {
      /**
       * Whether to inject an LLM directive hint into generated pages. In SSG
       * HTML output, it is rendered as a visually hidden plain-text DOM element
       * with llms.txt, llms-full.txt, and the current page's Markdown version.
       * In SSG-MD Markdown output, it is rendered as a leading blockquote
       * string.
       * @default true
       */
      injectLlmsHint?: boolean;
      /**
       * Options for LlmsViewOptions component dropdown menu.
       * Set to `false` or an empty array to hide the view options UI.
       * @default ['markdownLink', 'viewMarkdown', 'chatgpt', 'claude']
       */
      viewOptions?: false | LlmsViewOption[];
      /**
       * Where to display the LLM UI components.
       * - 'title': Show as buttons in DocHeader below the H1 title (default)
       * - 'outline': Show as separate rows in the outline sidebar
       * - 'none': Do not automatically render LLM UI components (useful when placing them manually in custom DocHeader or layout slots while keeping `injectLlmsHint` enabled)
       * @default 'title'
       */
      placement?: 'title' | 'outline' | 'none';
    }
  | boolean;

export interface EditLink {
  /**
   * Custom repository url for edit link.
   * @example 'https://github.com/web-infra-dev/rspress/tree/main/packages/document/docs'
   */
  docRepoBaseUrl: string;
}

/**
 * HomeLayout footer config
 * If you need more advanced customization, please use `rspress eject HomeFooter`
 */
export interface Footer {
  message?: string;
}

export type LastUpdatedAuthor =
  | boolean
  | ((info: { name: string; email: string; filePath: string }) => string);

export type NormalizedLastUpdated = boolean | { author?: boolean };

export type LastUpdated =
  | boolean
  | {
      /**
       * Whether to display the last author of the file (from git log).
       * - `false`: hide the author.
       * - `true`: show the commit author's name.
       * - function: receives `{ name, email, filePath }` and returns the display string.
       * @default false
       */
      author?: LastUpdatedAuthor;
    };

export type NormalizedDarkMode =
  'light' | 'dark' | 'auto' | 'force-light' | 'force-dark' | 'force-auto';

export type DarkMode = boolean | NormalizedDarkMode;

export type ThemeConfig = {
  /**
   * Whether to enable dark mode and how to resolve the default theme.
   * - `true`: same as `'auto'`.
   * - `false`: same as `'force-light'`.
   * @default true
   */
  darkMode?: DarkMode;
  /**
   * The nav items. When it's an object, the key is the version of current doc.
   * @default []
   */
  nav?: NavItem[] | { [key: string]: NavItem[] };
  /**
   * The sidebar items.
   */
  sidebar?: Sidebar;
  /**
   * Info for the edit link. If it's undefined, the edit link feature will
   * be disabled.
   */
  editLink?: EditLink;
  /**
   * Whether to display the last update time of the file.
   * Set `author` to show the last commit author.
   * @default false
   */
  lastUpdated?: LastUpdated;
  /**
   * The social links to be displayed at the end of the nav bar. Perfect for
   * placing links to social services such as GitHub, X, Facebook, etc.
   * @default []
   */
  socialLinks?: SocialLink[];
  /**
   * The homeLayout footer configuration.
   */
  footer?: Footer;
  /**
   * Locale config
   */
  locales?: LocaleConfig[];
  /**
   * Whether to open the full text search
   */
  search?: boolean;
  /**
   * The behavior of hiding navbar
   * Currently, Rspress V2 does not implement `hideNavBar`
   * @default 'never'
   */
  hideNavbar?: 'always' | 'auto' | 'never';
  /**
   * Whether to enable view transition animation for pages switching
   * Currently, Rspress V2 does not implement `hideNavBar`
   * @default false
   */
  enableContentAnimation?: boolean;
  /**
   * Whether to enable view transition animation for the theme
   * @default false
   */
  enableAppearanceAnimation?: boolean;
  /**
   * Enable scroll to top button on documentation
   * @default true
   */
  enableScrollToTop?: boolean;
  /**
   * Whether to redirect to the closest locale when the user visits the site.
   * @deprecated Use `route.localeRedirect` instead.
   * @default 'auto'
   */
  localeRedirect?: 'auto' | 'never' | 'only-default-lang';
  /**
   * Whether to show the fallback heading title when the heading title is not presented but `frontmatter.title` exists
   * @default true
   */
  fallbackHeadingTitle?: boolean;
  /**
   * LLMS UI components configuration.
   * When enabled, LlmsCopyButton and LlmsViewOptions will be automatically
   * added below H1 headers or to the outline sidebar.
   */
  llmsUI?: LlmsUI;
};

export interface NormalizedLocales extends Omit<LocaleConfig, 'sidebar'> {
  sidebar: NormalizedSidebar;
}

export interface NormalizedThemeConfig extends Omit<
  ThemeConfig,
  'lastUpdated' | 'locales' | 'sidebar'
> {
  lastUpdated?: NormalizedLastUpdated;
  locales: NormalizedLocales[];
  sidebar: NormalizedSidebar;
}

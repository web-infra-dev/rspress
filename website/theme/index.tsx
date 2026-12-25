import {
  pathnameToRouteService,
  useFrontmatter,
  useHead,
  useI18n,
  useLang,
  useLocation,
  usePage,
} from '@rspress/core/runtime';
import {
  Banner,
  DocLayout as BasicDocLayout,
  HomeHero as BasicHomeHero,
  HomeLayout as BasicHomeLayout,
  getCustomMDXComponent as basicGetCustomMDXComponent,
  Callout,
  type DocLayoutProps,
  type HomeHeroProps,
  type HomeLayoutProps,
  Link as BasicLink,
  type LinkProps,
} from '@rspress/core/theme-original';
import { Search as PluginAlgoliaSearch } from '@rspress/plugin-algolia/runtime';
import { NavIcon } from '@rstackjs/doc-ui/nav-icon';
import { forwardRef, type PropsWithChildren, useState } from 'react';
import { CssModificationProvider } from '../docs/components/CssModificationContext';
import { CssStyleSync } from '../docs/components/CssStyleSync';
import { SlotPreview, SlotPreviewLayout } from '../docs/components/SlotPreview';
import { BlogBackButton } from './components/BlogBackButton';
import { HeroInteractive } from './components/HeroInteractive';
import { HomeInstall } from './components/HomeInstall';
import { HomeSections } from './components/HomeSections';
import { Tag } from './components/Tag';
import { ToolStack } from './components/ToolStack';
import { PresetOutline } from './components/PresetDocChrome';
import { defaultThemePresetId, themePresets } from './presets/registry';
import {
  useThemePreset,
  ThemePresetProvider,
} from './presets/ThemePresetProvider';
import { searchLocales } from './searchLocales';
import './index.css';

// Keep the language menu usable while the Arabic guides are being translated.
const Link = forwardRef<HTMLAnchorElement, LinkProps>((props, ref) => {
  const { href, hrefLang } = props;
  if (hrefLang === 'ar' && href && !pathnameToRouteService(href)) {
    return <BasicLink {...props} href="/ar/" ref={ref} />;
  }
  return <BasicLink {...props} ref={ref} />;
});

function HomeLayout(props: HomeLayoutProps) {
  return (
    <BasicHomeLayout
      {...props}
      afterFeatures={
        <SlotPreview name="afterFeatures">
          {props.afterFeatures}
          <HomeSections />
          <ToolStack />
        </SlotPreview>
      }
      afterHeroActions={<HomeInstall />}
    />
  );
}

const HomeHero = ({ image: _, ...otherProps }: HomeHeroProps) => {
  return <BasicHomeHero image={<HeroInteractive />} {...otherProps} />;
};

const Layout = () => (
  <CssModificationProvider>
    <ThemePresetProvider
      presets={themePresets}
      defaultPresetId={defaultThemePresetId}
    >
      <CssStyleSync />
      <WebsiteLayout />
    </ThemePresetProvider>
  </CssModificationProvider>
);

function SidebarToggle() {
  const [expanded, setExpanded] = useState(true);
  const t = useI18n<typeof import('i18n')>();
  const { page } = usePage();
  const { frontmatter } = useFrontmatter();
  if (
    (page.pageType !== 'doc' && page.pageType !== 'doc-wide') ||
    (frontmatter.sidebar ?? true) !== true
  ) {
    return null;
  }
  const label = t(expanded ? 'hideSidebar' : 'showSidebar');

  return (
    <button
      type="button"
      className="website-sidebar-toggle"
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d={page.lang === 'ar' ? 'M15 4v16' : 'M9 4v16'} />
      </svg>
    </button>
  );
}

function WebsiteLayout() {
  const { page } = usePage();
  useHead({ htmlAttrs: { dir: page.lang === 'ar' ? 'rtl' : 'ltr' } });
  const t = useI18n<typeof import('i18n')>();
  const { activePreset, activeModule } = useThemePreset();
  const isHomePage = page.pageType === 'home';
  return (
    <SlotPreviewLayout
      layout={activeModule?.Layout}
      themeKey={activePreset.id}
      beforeNav={
        isHomePage ? (
          <Banner
            href={t('bannerHref')}
            message={t('bannerMessage')}
            storageKey="rp-banner-rspress-custom-theme-v2-closed"
          />
        ) : null
      }
      beforeNavTitle={<NavIcon />}
      afterNavTitle={<SidebarToggle />}
    />
  );
}

const DocLayout = (props: DocLayoutProps) => {
  return (
    <BasicDocLayout
      {...props}
      beforeDocContent={
        <SlotPreview name="beforeDocContent">
          <BlogBackButton />
          {props.beforeDocContent}
        </SlotPreview>
      }
    />
  );
};

const Search = () => {
  const lang = useLang();
  return (
    <PluginAlgoliaSearch
      docSearchProps={{
        appId: 'DIDX9ZTSBM', // cspell:disable-line
        apiKey: 'd33cfed9ffae0e79412cfc3785d3a67f', // cspell:disable-line
        indexName: 'rspress-v2-crawler-doc_search_rspress_v2_pages',
        searchParameters: {
          facetFilters: [`lang:${lang}`],
        },
      }}
      locales={searchLocales}
    />
  );
};

function getCustomMDXComponent() {
  const { h1: H1, ...components } = basicGetCustomMDXComponent();

  const MyH1 = ({ children, ...props }: PropsWithChildren) => {
    const {
      frontmatter: { tag },
    } = useFrontmatter();
    const { pathname } = useLocation();
    const isEjectOnly = pathname.includes('/ui/layout-components');
    const isNonEjectable = tag?.includes('non-ejectable');
    const t = useI18n<typeof import('i18n')>();
    const lang = useLang();

    return (
      <>
        <H1 {...props}>{children}</H1>
        {isEjectOnly ? (
          <Callout type="warning">
            {isEjectOnly ? (
              <p>
                {t('ejectOnlyDescription').split('<link>')[0]}{' '}
                <Link
                  href={`${lang === 'en' ? '' : '/' + lang}/guide/basic/custom-theme`}
                >
                  {t('customThemeLink')}
                </Link>{' '}
                {t('ejectOnlyDescription').split('<link>')[1]}
              </p>
            ) : null}
          </Callout>
        ) : null}
        {isNonEjectable ? (
          <Callout type="warning">
            <p>
              {t('nonEjectableDescription').split('<link>')[0]}
              <Link
                href={`${lang === 'en' ? '' : '/' + lang}/guide/basic/custom-theme`}
              >
                {' '}
                {t('customThemeLink')}
              </Link>
              {t('nonEjectableDescription').split('<link>')[1]}
            </p>
          </Callout>
        ) : null}
      </>
    );
  };
  return {
    ...components,
    h1: MyH1,
  };
}

export * from '@rspress/core/theme-original';
export {
  DocLayout,
  getCustomMDXComponent,
  HomeHero,
  HomeLayout,
  Layout,
  Link,
  Search,
  PresetOutline as Outline,
  Tag,
};

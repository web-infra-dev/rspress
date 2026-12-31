import {
  useFrontmatter,
  useI18n,
  useLang,
  useLocation,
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
  Link,
} from '@rspress/core/theme-original';
import {
  Search as PluginAlgoliaSearch,
  ZH_LOCALES,
} from '@rspress/plugin-algolia/runtime';
import { NavIcon } from '@rstackjs/doc-ui/nav-icon';
import type { PropsWithChildren } from 'react';
import { CssModificationProvider } from '../docs/components/CssModificationContext';
import { CssStyleSync } from '../docs/components/CssStyleSync';
import { SlotPreview, SlotPreviewLayout } from '../docs/components/SlotPreview';
import { SearchHit, withRecommendations } from './components/AskRspress';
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
import './index.css';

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

function WebsiteLayout() {
  const t = useI18n<typeof import('i18n')>();
  const { pathname } = useLocation();
  const { activePreset, activeModule } = useThemePreset();
  const isHomePage = pathname === '/' || pathname === '/zh/';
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
        placeholder:
          lang === 'zh'
            ? '搜索文档或直接提问…'
            : 'Search docs or ask a question…',
        hitComponent: SearchHit,
        transformSearchClient: withRecommendations(lang === 'zh' ? 'zh' : 'en'),
        searchParameters: {
          facetFilters: [`lang:${lang}`],
        },
      }}
      locales={ZH_LOCALES}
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
                  href={`${lang === 'en' ? '' : '/zh'}/guide/basic/custom-theme`}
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
                href={`${lang === 'en' ? '' : '/zh'}/guide/basic/custom-theme`}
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
  Search,
  PresetOutline as Outline,
  Tag,
};

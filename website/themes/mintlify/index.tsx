import './index.css';
import {
  isExternalUrl,
  matchNavbar,
  useFrontmatter,
  useI18n,
  useLang,
  useLocation,
  useNav,
  usePage,
} from '@rspress/core/runtime';
import {
  Layout as OriginalLayout,
  Link,
  type LayoutProps,
  NavHamburger,
  NavList,
  Sidebar,
  Toc,
  useDynamicToc,
} from '@rspress/core/theme-original';

export * from '@rspress/core/theme-original';

function SectionNav() {
  const nav = useNav();
  const lang = useLang();
  const sections = nav.filter(
    item =>
      'link' in item &&
      item.link &&
      !isExternalUrl(item.link) &&
      !('items' in item && item.items.length),
  );
  if (!sections.length) return null;

  return (
    <nav
      className="rp-mintlify-sections"
      aria-label={lang.startsWith('zh') ? '文档栏目' : 'Documentation sections'}
    >
      <NavList items={sections} />
    </nav>
  );
}

// NavList slots can emit the same <li> as configured links. Keep slot content
// outside the range that moves to the section row, without wrapping its DOM.
function beforeItems(slot: LayoutProps['beforeLeftNavItems']) {
  return slot == null ? (
    slot
  ) : (
    <>
      {slot}
      <template className="rp-mintlify-before" />
    </>
  );
}

function afterItems(slot: LayoutProps['afterLeftNavItems']) {
  return slot == null ? (
    slot
  ) : (
    <>
      <template className="rp-mintlify-after" />
      {slot}
    </>
  );
}

function PageTools() {
  const nav = useNav();
  const headers = useDynamicToc();
  const { frontmatter } = useFrontmatter();
  const { pathname } = useLocation();
  const t = useI18n();
  const section = nav.find(
    item =>
      'link' in item &&
      !isExternalUrl(item.link) &&
      matchNavbar(item, pathname),
  );
  const showContents =
    headers.length > 0 &&
    frontmatter.outline !== false &&
    !frontmatter.overview;
  if (!section && !showContents) return null;

  return (
    <div className="rp-mintlify-page-tools">
      {section && 'link' in section && (
        <Link href={section.link} className="rp-mintlify-section-link">
          {section.text}
        </Link>
      )}
      {showContents && (
        <details key={pathname} className="rp-mintlify-toc">
          <summary>{t('outlineTitle')}</summary>
          <nav
            onClick={event => {
              if ((event.target as Element).closest('a'))
                event.currentTarget.parentElement?.removeAttribute('open');
            }}
          >
            <Toc />
          </nav>
        </details>
      )}
    </div>
  );
}

export function Layout(props: LayoutProps) {
  const { page } = usePage();
  const { frontmatter } = useFrontmatter();
  const isDoc = page.pageType === 'doc' || page.pageType === 'doc-wide';
  if (!isDoc || import.meta.env.SSG_MD) return <OriginalLayout {...props} />;
  return (
    <OriginalLayout
      {...props}
      afterNavMenu={
        <>
          <div className="rp-mintlify-menu">
            <NavHamburger
              beforeLeftNavItems={
                <>
                  {frontmatter.sidebar !== false &&
                    frontmatter.sidebar !== 'placeholder' && (
                      <nav className="rp-mintlify-menu-sidebar">
                        <Sidebar />
                      </nav>
                    )}
                  {props.beforeLeftNavItems}
                </>
              }
              afterLeftNavItems={props.afterLeftNavItems}
              beforeRightNavItems={props.beforeRightNavItems}
              afterRightNavItems={props.afterRightNavItems}
            />
          </div>
          {props.afterNavMenu}
        </>
      }
      beforeLeftNavItems={beforeItems(props.beforeLeftNavItems)}
      afterLeftNavItems={afterItems(props.afterLeftNavItems)}
      beforeRightNavItems={beforeItems(props.beforeRightNavItems)}
      afterRightNavItems={afterItems(props.afterRightNavItems)}
      afterNav={
        <>
          <SectionNav />
          {props.afterNav}
        </>
      }
      beforeDocContent={
        <>
          <PageTools />
          {props.beforeDocContent}
        </>
      }
    />
  );
}

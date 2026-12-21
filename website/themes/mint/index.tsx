import './index.css';
import {
  isExternalUrl,
  matchNavbar,
  useLang,
  useLocation,
  useNav,
  usePage,
} from '@rspress/core/runtime';
import {
  Layout as OriginalLayout,
  type LayoutProps,
  Link,
  NavList,
} from '@rspress/core/theme-original';

export * from '@rspress/core/theme-original';

// Mark the edges of configured links so custom navigation slots stay visible.
function navSlot(
  slot: LayoutProps['beforeLeftNavItems'],
  side: 'before' | 'after',
) {
  if (slot == null) return slot;
  return (
    <>
      {side === 'after' && <template className="rp-mint-after" />}
      {slot}
      {side === 'before' && <template className="rp-mint-before" />}
    </>
  );
}

export function Layout(props: LayoutProps) {
  const { page } = usePage();
  const nav = useNav();
  const lang = useLang();
  const { pathname } = useLocation();
  if (import.meta.env.SSG_MD || page.pageType !== 'doc') {
    return <OriginalLayout {...props} />;
  }

  const sections = nav.filter(
    item =>
      'link' in item &&
      item.link &&
      !isExternalUrl(item.link) &&
      !('items' in item && item.items.length),
  );
  if (!sections.length) return <OriginalLayout {...props} />;
  const active = sections.find(
    item => 'link' in item && matchNavbar(item, pathname),
  );

  return (
    <OriginalLayout
      {...props}
      beforeLeftNavItems={navSlot(props.beforeLeftNavItems, 'before')}
      afterLeftNavItems={navSlot(props.afterLeftNavItems, 'after')}
      beforeRightNavItems={navSlot(props.beforeRightNavItems, 'before')}
      afterRightNavItems={navSlot(props.afterRightNavItems, 'after')}
      beforeSidebar={
        <>
          <nav
            className="rp-mint-sections"
            aria-label={
              lang.startsWith('zh') ? '文档栏目' : 'Documentation sections'
            }
          >
            <NavList items={sections} />
          </nav>
          {props.beforeSidebar}
        </>
      }
      beforeDocContent={
        <>
          {active && 'link' in active && (
            <Link className="rp-mint-section" href={active.link}>
              {active.text}
            </Link>
          )}
          {props.beforeDocContent}
        </>
      }
    />
  );
}

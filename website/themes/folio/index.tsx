import './index.css';
import { useLang, useNav, usePage } from '@rspress/core/runtime';
import {
  Layout as OriginalLayout,
  type LayoutProps,
  NavList,
} from '@rspress/core/theme-original';

export * from '@rspress/core/theme-original';

function SectionNav() {
  const nav = useNav();
  const lang = useLang();
  const sections = nav.filter(
    item =>
      'link' in item && item.link && !('items' in item && item.items.length),
  );
  if (!sections.length) return null;

  return (
    <nav
      className="rp-folio-sections"
      aria-label={lang === 'zh' ? '文档栏目' : 'Documentation sections'}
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
      <template className="rp-folio-before" />
    </>
  );
}

function afterItems(slot: LayoutProps['afterLeftNavItems']) {
  return slot == null ? (
    slot
  ) : (
    <>
      <template className="rp-folio-after" />
      {slot}
    </>
  );
}

export function Layout(props: LayoutProps) {
  const { page } = usePage();
  return (
    <OriginalLayout
      {...props}
      beforeLeftNavItems={beforeItems(props.beforeLeftNavItems)}
      afterLeftNavItems={afterItems(props.afterLeftNavItems)}
      beforeRightNavItems={beforeItems(props.beforeRightNavItems)}
      afterRightNavItems={afterItems(props.afterRightNavItems)}
      afterNav={
        <>
          {(page.pageType === 'doc' || page.pageType === 'doc-wide') && (
            <SectionNav />
          )}
          {props.afterNav}
        </>
      }
    />
  );
}

import type {
  NavItem,
  NavItemWithChildren,
  NavItemWithLink,
  NavItemWithLinkAndChildren,
} from '@rspress/core';
import { matchNavbar, useLocation } from '@rspress/core/runtime';
import type { HoverGroupProps } from '@rspress/core/theme';
import {
  IconArrowDown,
  Link,
  SvgWrapper,
  Tag,
  useHoverGroup,
} from '@rspress/core/theme';
import cls from 'clsx';
import { type MouseEventHandler, type ReactNode, useMemo } from 'react';
import { NavListContext } from '../NavList/context';
import { useLangsMenu, useVersionsMenu } from './hooks';
import './NavMenu.scss';

export const SvgDown = (props: React.SVGProps<SVGSVGElement>) => {
  return <SvgWrapper icon={IconArrowDown} {...props} />;
};

export function NavMenuItemInner({
  menuItem,
  children,
}: {
  menuItem: Partial<NavItemWithLink>;
  children?: ReactNode;
}) {
  return (
    <>
      {'link' in menuItem && typeof menuItem.link === 'string' ? (
        <Link
          href={menuItem.link}
          download={menuItem.download}
          className="rp-nav-menu__item__container"
          hrefLang={menuItem.lang}
          lang={menuItem.lang}
          rel={menuItem.rel}
        >
          {menuItem.icon && (
            <SvgWrapper
              icon={menuItem.icon}
              className="rp-nav-menu__item__leading-icon"
            />
          )}
          {menuItem.text}
          {menuItem.tag && <Tag tag={menuItem.tag} />}
          {children}
        </Link>
      ) : (
        <div className="rp-nav-menu__item__container">
          {menuItem.icon && (
            <SvgWrapper
              icon={menuItem.icon}
              className="rp-nav-menu__item__leading-icon"
            />
          )}
          {menuItem.text}
          {menuItem.tag && <Tag tag={menuItem.tag} />}
          {children}
        </div>
      )}
    </>
  );
}

export function NavMenuItemWithChildren({
  menuItem,
  activeMatcher,
  onLocaleSelect,
}: {
  menuItem: NavItemWithChildren | NavItemWithLinkAndChildren;
  activeMatcher?: HoverGroupProps['activeMatcher'];
  onLocaleSelect?: MouseEventHandler<HTMLLIElement>;
}) {
  const { handleMouseEnter, handleMouseLeave, hoverGroup } = useHoverGroup({
    items: menuItem.items,
    activeMatcher,
  });

  const hasItems = menuItem.items.length > 0;

  return (
    <li
      className="rp-nav-menu__item"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleMouseEnter}
      onClickCapture={onLocaleSelect}
      onAuxClickCapture={onLocaleSelect}
    >
      <NavMenuItemInner menuItem={menuItem}>
        {hasItems && <SvgDown className="rp-nav-menu__item__icon" />}
      </NavMenuItemInner>
      {hoverGroup}
    </li>
  );
}

export function NavMenuItemWithLink({
  menuItem,
}: {
  menuItem: NavItemWithLink;
}) {
  const { pathname } = useLocation();
  const isActive = useMemo(() => {
    return matchNavbar(menuItem, pathname);
  }, [menuItem, pathname]);

  return (
    <li
      className={cls(
        'rp-nav-menu__item',
        isActive ? 'rp-nav-menu__item--active' : '',
      )}
    >
      <NavMenuItemInner menuItem={menuItem} />
    </li>
  );
}

export function NavMenuItem({ menuItem }: { menuItem: NavItem }) {
  if (
    'items' in menuItem &&
    Array.isArray(menuItem.items) &&
    menuItem.items.length > 0
  ) {
    return <NavMenuItemWithChildren menuItem={menuItem} />;
  }

  if ('link' in menuItem && menuItem.link.length > 0) {
    return <NavMenuItemWithLink menuItem={menuItem as NavItemWithLink} />;
  }

  return (
    <li className="rp-nav-menu__item">
      <NavMenuItemInner menuItem={menuItem} />
    </li>
  );
}

export function NavMenuDivider() {
  return <div className="rp-nav-menu__divider"></div>;
}

export function NavLangs() {
  const { items, activeValue, onLocaleSelect } = useLangsMenu();

  return items.length > 1 ? (
    <NavMenuItemWithChildren
      menuItem={{ text: activeValue, items }}
      activeMatcher={item => item.text === activeValue}
      onLocaleSelect={onLocaleSelect}
    />
  ) : null;
}

export function NavVersions() {
  const { activeValue, items } = useVersionsMenu();

  return items.length > 1 ? (
    <NavMenuItemWithChildren
      menuItem={{ text: activeValue, items }}
      activeMatcher={item => item.text === activeValue}
    />
  ) : null;
}

export function NavMenu({
  menuItems,
  position,
  beforeNavItems,
  afterNavItems,
}: {
  menuItems: NavItem[];
  position?: 'left' | 'right';
  beforeNavItems?: ReactNode;
  afterNavItems?: ReactNode;
}) {
  const items = useMemo(() => {
    return position
      ? menuItems.filter(item => (item.position ?? 'right') === position)
      : menuItems;
  }, [menuItems, position]);

  if (!items.length && beforeNavItems == null && afterNavItems == null)
    return null;

  return (
    <ul className={cls('rp-nav-menu', position && `rp-nav-menu--${position}`)}>
      <NavListContext.Provider value="items">
        {beforeNavItems}
        {items.map((item, index) => (
          <NavMenuItem key={index} menuItem={item} />
        ))}
        {afterNavItems}
      </NavListContext.Provider>
    </ul>
  );
}

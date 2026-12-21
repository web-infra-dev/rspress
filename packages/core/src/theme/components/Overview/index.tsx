import type {
  NormalizedSidebarGroup,
  SidebarDivider,
  SidebarItem,
  SidebarSectionHeader,
} from '@rspress/core';
import {
  isEqualPath,
  normalizeHref,
  removeBase,
  useI18n,
  usePageData,
  useSidebar,
} from '@rspress/core/runtime';
import {
  FallbackHeading,
  type Group,
  type GroupItem,
  OverviewGroup,
} from '@rspress/core/theme';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  isSidebarDivider,
  isSidebarSectionHeader,
  isSidebarSingleFile,
} from '../Sidebar/utils';
import './index.scss';
import { findItemByRoutePath } from './utils';

// Utility function to normalize text for search
const normalizeText = (s: string) => s.toLowerCase().replace(/-/g, ' ');

const matchesNormalizedQuery = (text: string, normalizedQuery: string) =>
  normalizeText(text).includes(normalizedQuery);

const normalizeOverviewPath = (path: string) =>
  removeBase(normalizeHref(path.replace(/#.*$/, ''), true));

function buildOverviewModuleMap<T extends { routePath: string }>(
  modules: T[],
): Map<string, T> {
  const map = new Map<string, T>();
  for (const mod of modules) {
    const key = normalizeOverviewPath(mod.routePath);
    if (!map.has(key)) {
      map.set(key, mod);
    }
  }
  return map;
}

function getChildLink(
  traverseItem:
    | SidebarDivider
    | SidebarItem
    | NormalizedSidebarGroup
    | SidebarSectionHeader,
): string {
  if ('link' in traverseItem && traverseItem.link) {
    return traverseItem.link;
  }
  if ('items' in traverseItem) {
    return getChildLink(traverseItem.items[0]);
  }
  return '';
}

// JSX fragment for the search input
const OverviewSearchInput = ({
  query,
  setQuery,
  searchRef,
}: {
  query: string;
  setQuery: (query: string) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
}) => {
  const t = useI18n();
  return (
    <div className="rp-overview-search">
      <label htmlFor="api-filter" className="rp-overview-search__label">
        {t('overview.filterNameText')}
      </label>
      <input
        ref={searchRef}
        type="search"
        placeholder={t('overview.filterPlaceholderText')}
        id="api-filter"
        value={query}
        onChange={e => setQuery(e.target.value)}
        className="rp-overview-search__input"
      />
    </div>
  );
};

// JSX fragment for rendering a group

export function Overview(props: {
  content?: React.ReactNode;
  groups?: Group[];
  overviewHeaders?: number[];
}) {
  const {
    siteData,
    page: { routePath, title, frontmatter },
  } = usePageData();
  const { content, groups: customGroups } = props;
  const t = useI18n();

  // Added state for search query
  const [query, setQuery] = useState('');
  // Added ref for search input
  const searchRef = useRef<HTMLInputElement>(null);

  // Added effect to focus search input on mount
  useEffect(() => {
    if (frontmatter.overview === true) {
      searchRef.current?.focus();
    }
  }, []);

  const { pages } = siteData;
  const rawSidebarGroups = useSidebar() as (
    NormalizedSidebarGroup | SidebarItem
  )[];

  const overviewSidebarGroups = useMemo(() => {
    if (customGroups) {
      return [];
    }
    if (rawSidebarGroups[0]?.link !== routePath) {
      return findItemByRoutePath(rawSidebarGroups, routePath);
    }
    return rawSidebarGroups;
  }, [customGroups, rawSidebarGroups, routePath]);

  const computedGroups = useMemo(() => {
    if (customGroups) {
      return customGroups;
    }

    const canNormalizePath =
      typeof normalizeHref === 'function' && typeof removeBase === 'function';
    const routePrefix = routePath.replace(/overview$/, '');
    const normalizedRoutePath = canNormalizePath
      ? normalizeOverviewPath(routePath)
      : '';
    const subFilter = (link: string) =>
      link.startsWith(routePrefix) &&
      (canNormalizePath
        ? normalizeOverviewPath(link) !== normalizedRoutePath
        : !isEqualPath(link, routePath));

    const overviewModules = pages.filter(page => subFilter(page.routePath));
    const overviewModuleMap = canNormalizePath
      ? buildOverviewModuleMap(overviewModules)
      : null;

    const findPageModule = (link: string) =>
      overviewModuleMap
        ? overviewModuleMap.get(normalizeOverviewPath(link))
        : overviewModules.find(m => isEqualPath(m.routePath, link));

    const normalizeSidebarItem = (
      item:
        | SidebarItem
        | SidebarDivider
        | NormalizedSidebarGroup
        | SidebarSectionHeader,
      sidebarGroup?: NormalizedSidebarGroup,
    ): GroupItem | false => {
      if (isSidebarDivider(item) || isSidebarSectionHeader(item)) {
        return false;
      }
      // do not display overview title in sub pages overview
      if (item.link === `${routePath}index` && frontmatter?.overview === true) {
        return false;
      }
      // props > frontmatter in single file > _meta.json config in a file > frontmatter in overview page > _meta.json config in sidebar
      const overviewHeaders = props?.overviewHeaders ??
        item.overviewHeaders ??
        (frontmatter?.overviewHeaders as number[]) ??
        sidebarGroup?.overviewHeaders ?? [2];
      // sidebar items link without base path
      const pageModule = findPageModule(item.link || '');
      const link = getChildLink(item);
      return {
        text: item.text,
        link,
        headers:
          pageModule?.toc?.filter(header =>
            overviewHeaders.some(depth => header.depth === depth),
          ) || [],
      };
    };

    return overviewSidebarGroups
      .filter(normalizedSidebarGroup => {
        const sidebarGroup = normalizedSidebarGroup as NormalizedSidebarGroup;
        if (Array.isArray(sidebarGroup?.items)) {
          return sidebarGroup.items.some(item => subFilter(getChildLink(item)));
        }
        return (
          isSidebarSingleFile(sidebarGroup) &&
          subFilter(getChildLink(sidebarGroup))
        );
      })
      .map(normalizedSidebarGroup => {
        const sidebarGroup = normalizedSidebarGroup as NormalizedSidebarGroup;
        let items: GroupItem[] = [];
        if (sidebarGroup?.items) {
          items = sidebarGroup.items
            .map(item => normalizeSidebarItem(item, sidebarGroup))
            .filter(Boolean) as GroupItem[];
        } else if (isSidebarSingleFile(sidebarGroup)) {
          items = [
            normalizeSidebarItem({
              link: sidebarGroup.link,
              text: sidebarGroup.text || '',
              tag: sidebarGroup.tag,
              _fileKey: sidebarGroup._fileKey,
              overviewHeaders: sidebarGroup.overviewHeaders,
            } as SidebarItem) as GroupItem,
          ];
        }
        return {
          name: sidebarGroup.text || '',
          items,
        };
      }) as Group[];
  }, [
    customGroups,
    overviewSidebarGroups,
    pages,
    routePath,
    frontmatter,
    props?.overviewHeaders,
  ]);

  const groups = customGroups ?? computedGroups;

  // Added filtering functionality
  const filtered: Group[] = useMemo(() => {
    if (!query) return groups;
    const normalizedQuery = normalizeText(query);

    return groups
      .map(group => {
        if (matchesNormalizedQuery(group.name, normalizedQuery)) {
          return group;
        }

        const matchedItems = group.items
          .map(item => {
            if (matchesNormalizedQuery(item.text || '', normalizedQuery)) {
              return item;
            }
            const matchedHeaders = item.headers?.filter(({ text }) =>
              matchesNormalizedQuery(text, normalizedQuery),
            );
            return matchedHeaders?.length
              ? { ...item, headers: matchedHeaders }
              : null;
          })
          .filter(Boolean) as GroupItem[];

        return matchedItems.length ? { ...group, items: matchedItems } : null;
      })
      .filter(Boolean) as Group[];
  }, [groups, query]);

  const overviewTitle = title || 'Overview';

  if (import.meta.env.SSG_MD) {
    return (
      <>
        <FallbackHeading level={1} title={overviewTitle} />
        {groups.map(group => (
          <OverviewGroup key={group?.name} group={group} />
        ))}
      </>
    );
  }

  return (
    <div className="rspress-doc rp-doc rspress-overview rp-overview">
      <FallbackHeading level={1} title={overviewTitle} />
      <OverviewSearchInput
        query={query}
        setQuery={setQuery}
        searchRef={searchRef}
      />
      {content}
      {filtered.length > 0 ? (
        filtered.map(group => <OverviewGroup key={group?.name} group={group} />)
      ) : (
        <div className="rp-overview__empty">{`${t('overview.filterNoResultText')}: ${query}`}</div>
      )}
    </div>
  );
}

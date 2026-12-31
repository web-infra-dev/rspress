import { describe, expect, it, rs } from '@rstest/core';
import { usePrevNextPage } from './usePrevNextPage';

let pathname = '/guide/b';

const sidebar = [
  { text: 'A', link: '/guide/a' },
  { text: 'B', link: '/guide/b' },
  { text: 'C', link: '/guide/c' },
];

rs.mock('@rspress/core/runtime', () => ({
  useLocation: () => ({ pathname }),
  useSidebar: () => sidebar,
  isEqualPath: (a: string, b: string) => a === b,
}));

describe('usePrevNextPage', () => {
  it('returns the adjacent pages of the current page', () => {
    pathname = '/guide/b';
    const { prevPage, nextPage } = usePrevNextPage();
    expect(prevPage?.link).toBe('/guide/a');
    expect(nextPage?.link).toBe('/guide/c');
  });

  it('returns no adjacent pages when the current page is not in the sidebar', () => {
    pathname = '/guide/unlisted';
    expect(usePrevNextPage()).toEqual({ prevPage: null, nextPage: null });
  });
});

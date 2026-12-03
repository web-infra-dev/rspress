import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderToMarkdownString } from 'react-render-to-markdown';
import { DocHeader } from './index';

let frontmatter: Record<string, any> = {};
let llmsUI: any = true;

rs.mock('@rspress/core/runtime', () => ({
  useFrontmatter: () => ({
    frontmatter,
  }),
  useSite: () => ({
    site: {
      themeConfig: {
        llmsUI,
      },
    },
  }),
}));

rs.mock('@rspress/core/theme', () => ({
  LlmsContainer: ({ children }: { children?: React.ReactNode }) => (
    <div className="rp-llms-container">{children}</div>
  ),
  LlmsCopyButton: () => <button type="button">Copy Markdown</button>,
  LlmsViewOptions: () => <button type="button">View options</button>,
  Tag: ({ tag }: { tag?: string }) =>
    tag ? <span data-tag={tag}>{tag}</span> : null,
}));

const originalEnableLlmsUI = import.meta.env.ENABLE_LLMS_UI;
const originalSsgMd = import.meta.env.SSG_MD;

const setEnv = (
  key: 'ENABLE_LLMS_UI' | 'SSG_MD',
  value: boolean | undefined,
) => {
  if (!value) {
    delete (import.meta.env as unknown as Record<string, unknown>)[key];
    return;
  }

  (import.meta.env as unknown as Record<string, unknown>)[key] = value;
};

afterEach(() => {
  frontmatter = {};
  llmsUI = true;
  setEnv('ENABLE_LLMS_UI', originalEnableLlmsUI);
  setEnv('SSG_MD', originalSsgMd);
});

describe('DocHeader', () => {
  it('renders h1 separated from frontmatter tag and LLMS actions', () => {
    frontmatter = { tag: 'new' };
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    const markup = renderToStaticMarkup(
      <DocHeader id="getting-started">Getting Started</DocHeader>,
    );

    expect(markup).toContain('<header class="rp-doc-header">');
    expect(markup).toContain(
      '<h1 class="rp-toc-include rp-doc-header__title" id="getting-started">Getting Started</h1>',
    );
    expect(markup).toContain(
      '<div class="rp-doc-header__tags rp-not-doc"><span data-tag="new">new</span></div>',
    );
    expect(markup).toContain(
      '<div class="rp-doc-header__actions"><div class="rp-llms-container"><button type="button">Copy Markdown</button><button type="button">View options</button></div></div>',
    );
  });

  it('omits LLMS actions when placement is outline or none', () => {
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    llmsUI = { placement: 'outline' };
    expect(renderToStaticMarkup(<DocHeader>Title</DocHeader>)).not.toContain(
      'rp-doc-header__actions',
    );

    llmsUI = { placement: 'none' };
    expect(renderToStaticMarkup(<DocHeader>Title</DocHeader>)).not.toContain(
      'rp-doc-header__actions',
    );
  });

  it('supports custom beforeTitle, afterTitle, tag, and actions props', () => {
    frontmatter = { tag: 'new' };
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    const markup = renderToStaticMarkup(
      <DocHeader
        beforeTitle={<div className="custom-before">Internal Only</div>}
        afterTitle={<div className="custom-after">Meta row</div>}
        tag={null}
        actions={<button type="button">Custom Action</button>}
      >
        WebView
      </DocHeader>,
    );

    expect(markup).toContain('<div class="custom-before">Internal Only</div>');
    expect(markup).toContain('<div class="custom-after">Meta row</div>');
    expect(markup).not.toContain('rp-doc-header__tags');
    expect(markup).not.toContain('data-tag="new"');
    expect(markup).toContain(
      '<div class="rp-doc-header__actions"><button type="button">Custom Action</button></div>',
    );
    expect(markup).not.toContain('Copy Markdown');
  });

  it('hides actions when actions prop is null', () => {
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    const markup = renderToStaticMarkup(
      <DocHeader actions={null}>Title</DocHeader>,
    );

    expect(markup).not.toContain('rp-doc-header__actions');
    expect(markup).not.toContain('Copy Markdown');
  });

  it('renders plain heading when SSG_MD is enabled', async () => {
    frontmatter = { tag: 'new' };
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', true);

    const markdown = await renderToMarkdownString(
      <DocHeader id="intro">Introduction</DocHeader>,
    );

    expect(markdown).toBe('# Introduction\n\n');
  });
});

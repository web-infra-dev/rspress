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
  it('renders h1 without extra wrapper DOM alongside frontmatter tag and LLMS actions', () => {
    frontmatter = { tag: 'new' };
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    const markup = renderToStaticMarkup(
      <DocHeader id="getting-started">Getting Started</DocHeader>,
    );

    expect(markup).toBe(
      '<h1 class="rp-toc-include" id="getting-started">Getting Started <span data-tag="new">new</span></h1><div class="rp-llms-container"><button type="button">Copy Markdown</button><button type="button">View options</button></div>',
    );
  });

  it('omits LLMS actions when placement is outline or ENABLE_LLMS_UI is disabled', () => {
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    llmsUI = { placement: 'outline' };
    expect(renderToStaticMarkup(<DocHeader>Title</DocHeader>)).toBe(
      '<h1 class="rp-toc-include">Title</h1>',
    );

    llmsUI = true;
    setEnv('ENABLE_LLMS_UI', false);
    expect(renderToStaticMarkup(<DocHeader>Title</DocHeader>)).toBe(
      '<h1 class="rp-toc-include">Title</h1>',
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

    expect(markup).toBe(
      '<div class="custom-before">Internal Only</div><h1 class="rp-toc-include">WebView</h1><button type="button">Custom Action</button><div class="custom-after">Meta row</div>',
    );
  });

  it('hides actions when actions prop is null', () => {
    setEnv('ENABLE_LLMS_UI', true);
    setEnv('SSG_MD', false);

    const markup = renderToStaticMarkup(
      <DocHeader actions={null}>Title</DocHeader>,
    );

    expect(markup).toBe('<h1 class="rp-toc-include">Title</h1>');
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

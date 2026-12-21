import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PageIndexInfo, UserConfig } from '@rspress/core';
import { expect, test } from '@rstest/core';
import { pluginRss } from '../src/plugin-rss';

test('should omit theme controls from RSS while preserving article content', async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), 'rspress-rss-content-'));
  try {
    const htmlDir = path.join(outDir, 'blog', 'hello');
    await mkdir(htmlDir, { recursive: true });
    await writeFile(
      path.join(htmlDir, 'index.html'),
      `<html><body><main>
        <div class="rp-doc rspress-doc">
          <h1 id="hello"><a href="#hello" class="rp-header-anchor rp-link">#</a>Hello</h1>
          <div class="rp-not-doc rp-llms-container">
            <button class="rp-llms-copy-button"><svg><path d="M0 0" /></svg>Copy Markdown</button>
            <button class="rp-llms-view-options__trigger">View options</button>
          </div>
          <section><div><p>Nested <strong>article text</strong></p></div></section>
          <div class="rp-codeblock">
            <pre><code>const value = 1;</code></pre>
            <div class="rp-code-button-group">
              <button><svg><path d="M1 1" /></svg>Copy code</button>
            </div>
          </div>
          <p>Text after the nested code block</p>
          <img src="/article.png" alt="Article image">
          <svg class="article-diagram" viewBox="0 0 10 10"><path d="M2 2L8 8"></path></svg>
          <div class="rp-not-doc rp-prompt"><p>Article prompt</p></div>
        </div><footer>Page footer</footer>
      </main></body></html>`,
    );
    const config: UserConfig = {
      outDir,
      siteOrigin: 'https://example.com',
    };
    const page: PageIndexInfo = {
      routePath: '/blog/hello/',
      title: 'Hello',
      toc: [],
      content: 'Fallback plain text',
      frontmatter: { date: '2026-01-01' },
      lang: 'en',
      version: '',
      _filepath: '',
      _relativePath: '',
    };
    const plugin = pluginRss({ output: { type: 'rss' } });

    await plugin.beforeBuild!(config, true);
    await plugin.extendPageData!(page, true);
    await plugin.afterBuild!(config, true);

    const rss = await readFile(path.join(outDir, 'rss', 'blog.rss'), 'utf8');
    const content = rss.match(
      /<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/,
    )?.[1];
    expect(content).toBeDefined();
    expect(content).toContain('<h1 id="hello">Hello</h1>');
    expect(content).toContain('Nested <strong>article text</strong>');
    expect(content).toContain('<code>const value = 1;</code>');
    expect(content).toContain('Text after the nested code block');
    expect(content).toContain('src="/article.png"');
    expect(content).toContain('alt="Article image"');
    expect(content).toContain('class="article-diagram"');
    expect(content).toContain('d="M2 2L8 8"');
    expect(content).toContain('Article prompt');
    expect(content).not.toContain('rp-header-anchor');
    expect(content).not.toContain('Copy Markdown');
    expect(content).not.toContain('View options');
    expect(content).not.toContain('Copy code');
    expect(content).not.toContain('Page footer');
    expect(content).not.toContain('Fallback plain text');
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

import { describe, expect, test } from '@rstest/core';
import { extractHtmlContent } from './node';

describe('extractHtmlContent', () => {
  test('preserves nested article content and removes theme controls', () => {
    const html = `
      <main>
        <article class="rp-doc rspress-doc">
          <h1 id="article"><a class="rp-header-anchor rp-link" href="#article">#</a>Article</h1>
          <div class="rp-not-doc rp-llms-container">
            <button class="rp-llms-button"><svg><path d="M1 1" /></svg>Copy Markdown</button>
          </div>
          <button class="rp-llms-button">View options</button>
          <div class="article-body">
            <p>First paragraph</p>
            <img src="/article.png" alt="Article illustration">
            <svg aria-label="Article diagram"><path d="M0 0" /></svg>
            <div class="rp-codeblock">
              <pre><code>const answer = 42;</code></pre>
              <div class="rp-code-button-group"><button><svg></svg>Copy code</button></div>
              <button class="rp-codeblock__fold-btn">Expand code</button>
            </div>
            <div class="rp-not-doc rp-prompt">
              <span class="rp-prompt__icon"><svg></svg></span>
              <div class="rp-prompt__header-actions"><button>Copy prompt</button></div>
              <div class="rp-prompt__content">Explain this article</div>
            </div>
            <p>Last paragraph <a href="/related">Related article</a></p>
          </div>
        </article>
        <footer>Site footer</footer>
      </main>
    `;

    const content = extractHtmlContent(html);

    expect(content).toContain('<h1 id="article">Article</h1>');
    expect(content).toContain('First paragraph');
    expect(content).toContain(
      '<img src="/article.png" alt="Article illustration">',
    );
    expect(content).toContain('aria-label="Article diagram"');
    expect(content).toContain('d="M0 0"');
    expect(content).toContain('<pre><code>const answer = 42;</code></pre>');
    expect(content).toContain('class="rp-not-doc rp-prompt"');
    expect(content).toContain('Explain this article');
    expect(content).toContain('Last paragraph');
    expect(content).toContain('<a href="/related">Related article</a>');
    expect(content).not.toContain('rp-header-anchor');
    expect(content).not.toContain('rp-llms-container');
    expect(content).not.toContain('rp-llms-button');
    expect(content).not.toContain('rp-code-button-group');
    expect(content).not.toContain('rp-codeblock__fold-btn');
    expect(content).not.toContain('rp-prompt__header-actions');
    expect(content).not.toContain('rp-prompt__icon');
    expect(content).not.toContain('Copy Markdown');
    expect(content).not.toContain('View options');
    expect(content).not.toContain('Copy code');
    expect(content).not.toContain('Expand code');
    expect(content).not.toContain('Copy prompt');
    expect(content).not.toContain('Site footer');
  });

  test('matches complete class names without discarding similar content classes', () => {
    const content = extractHtmlContent(`
      <div class="rspress-doc-preview">Outside preview</div>
      <section class="rspress-doc">
        <p class="rp-llms-container-example">LLM example</p>
        <p class="custom-rp-llms-button">Button example</p>
        <p class="rp-code-button-group-example">Code example</p>
        <p class="rp-codeblock__fold-btn-example">Fold example</p>
        <a class="rp-header-anchor-example" href="#example">Anchor example</a>
        <p class="rp-prompt__header-actions-example">Prompt example</p>
        <span class="rp-prompt__icon-example">Icon example</span>
      </section>
    `);

    expect(content).not.toContain('Outside preview');
    expect(content).toContain('LLM example');
    expect(content).toContain('Button example');
    expect(content).toContain('Code example');
    expect(content).toContain('Fold example');
    expect(content).toContain('Anchor example');
    expect(content).toContain('Prompt example');
    expect(content).toContain('Icon example');
  });

  test('handles single-quoted attributes containing closing angle brackets', () => {
    const content = extractHtmlContent(`
      <section data-label='a > b' class='custom rspress-doc'>
        <div title='c > d'><p>Nested content</p></div>
        <button title='e > f' class='custom rp-llms-button'>Copy Markdown</button>
        <p>Following content</p>
      </section>
    `);

    expect(content).toContain('Nested content');
    expect(content).toContain('Following content');
    expect(content).not.toContain('Copy Markdown');
  });

  test.each([
    ['<!--', '-->'],
    ['<script>const example = `', '`;</script>'],
    ["<style>.example::before { content: '", "'; }</style>"],
  ])('ignores markup inside %s', (opening, closing) => {
    const outside = `${opening}<div class="rspress-doc">Fake article</div>${closing}`;
    const inside = `${opening}<button class="rp-llms-button">Example markup</button>${closing}`;
    const content = extractHtmlContent(
      `${outside}<div class="rspress-doc">${inside}<p>Article</p></div>`,
    );

    expect(content).toBe(`${inside}<p>Article</p>`);
  });

  test('keeps HTML void elements and self-closing SVGs from affecting nested content', () => {
    const illustration =
      '<img src="/article.png"><input disabled><br><svg><path d="M0 0" /></svg><svg />';
    const content = extractHtmlContent(`
      <div class="rspress-doc">${illustration}<div class="rp-code-button-group"><input><br><svg /><button>Copy code</button></div><p>After controls</p></div>
    `);

    expect(content).toBe(`${illustration}<p>After controls</p>`);
  });

  test('only reads class attributes when finding the article and theme controls', () => {
    const content = extractHtmlContent(`
      <div data-class="rspress-doc">Fake article</div>
      <div title='class="rspress-doc"'>Another fake article</div>
      <div class="rspress-doc">
        <p data-class="rp-llms-button">Data attribute example</p>
        <p title='class="rp-llms-button"'>Title attribute example</p>
      </div>
    `);

    expect(content).toContain('Data attribute example');
    expect(content).toContain('Title attribute example');
    expect(content).not.toContain('Fake article');
    expect(content).not.toContain('Another fake article');
  });

  test.each([
    '',
    '<main><p>Article</p></main>',
    '<div class="rspress-doc-preview">Preview</div>',
  ])('returns null when the document container is missing: %s', html => {
    expect(extractHtmlContent(html)).toBeNull();
  });
});

import { evaluate } from '@mdx-js/mdx';
import { describe, expect, it } from '@rstest/core';
import {
  Children,
  createContext,
  createElement,
  type ReactNode,
  type ComponentType,
  useContext,
  useState,
} from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToMarkdownString } from 'react-render-to-markdown';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { remarkSplitMdx, type RemarkSplitMdxOptions } from './remarkSplitMdx';

const sdkComponents = `export const sdkVersion = '4.2.0';

export const ReleaseLink = () => (
  <a href={\`https://example.com/sdk/releases/\${sdkVersion}\`}>release notes</a>
);

export const Container = ({ children }) => <div>{children}</div>;

export const Inline = ({ children }) => <span>{children}</span>;`;

async function render(
  input: string,
  components: Record<string, ComponentType<any>> = {},
  options: RemarkSplitMdxOptions = {},
) {
  const { default: Content } = await evaluate(input, {
    ...jsxRuntime,
    remarkPlugins: [remarkGfm, [remarkSplitMdx, options]],
  });
  return (
    await renderToMarkdownString(createElement(Content, { components }))
  ).trim();
}

function renderSdk(input: string) {
  return render(`${sdkComponents}\n\n${input}`);
}

describe('SDK content and paragraph exports', () => {
  it('preserves spaces next to an expression inside a flow component', async () => {
    const output = await renderSdk(
      '<Container>Hello {sdkVersion} world</Container>',
    );
    expect(output).toBe('Hello 4.2.0 world');
  });

  it('preserves whitespace-only text between expressions inside a flow component', async () => {
    const output = await renderSdk(
      '<Container>{sdkVersion} {sdkVersion}</Container>',
    );
    expect(output).toBe('4.2.0 4.2.0');
  });

  it.each(['# title', '> quote', '- item', '1. item', '---'])(
    'keeps %s as text after an inline expression',
    async text => {
      const literal = text.replace(
        /[#>.-]/g,
        char => `&#${char.charCodeAt(0)};`,
      );
      const output = await renderSdk(
        `<Container>{sdkVersion} ${literal}</Container>`,
      );
      expect(output).not.toContain('\n');
      expect(unified().use(remarkParse).parse(output).children).toMatchObject([
        {
          type: 'paragraph',
          children: [{ type: 'text', value: `4.2.0 ${text}` }],
        },
      ]);
    },
  );

  it.each(['# title', '> quote', '- item', '1. item', '--', '---', '==='])(
    'escapes %s at inline line starts inside a flow component',
    async text => {
      const literal = text.replace(
        /[#>.=-]/g,
        char => `&#${char.charCodeAt(0)};`,
      );
      const output = await renderSdk(
        `<Container>Intro\n${literal}</Container>`,
      );
      expect(unified().use(remarkParse).parse(output).children).toMatchObject([
        {
          type: 'paragraph',
          children: [{ type: 'text', value: `Intro\n${text}` }],
        },
      ]);
      const startOutput = await renderSdk(`<Container>${literal}</Container>`);
      expect(
        unified().use(remarkParse).parse(startOutput).children,
      ).toMatchObject([
        {
          type: 'paragraph',
          children: [{ type: 'text', value: text }],
        },
      ]);
    },
  );

  it('does not over-escape block-start markers mid-line after inline MDX', async () => {
    const input = `<ReleaseLink /> - description

{sdkVersion} + {sdkVersion} = {sdkVersion}

<ReleaseLink /> 1. item

<ReleaseLink /> # tag

**<ReleaseLink /> - bold**

Hello <Inline> - inline</Inline>

| Name | Detail |
| --- | --- |
| <ReleaseLink /> - cell | {sdkVersion} = 1 |`;

    const output = await renderSdk(input);
    expect(output).toBe(
      `[release notes](https://example.com/sdk/releases/4.2.0) - description

4.2.0 + 4.2.0 = 4.2.0

[release notes](https://example.com/sdk/releases/4.2.0) 1. item

[release notes](https://example.com/sdk/releases/4.2.0) # tag

**[release notes](https://example.com/sdk/releases/4.2.0) - bold**

Hello  - inline

| Name | Detail |
| - | - |
| [release notes](https://example.com/sdk/releases/4.2.0) - cell | 4.2.0 = 1 |`,
    );
  });

  it('does not escape mid-line inline JSX text starting with block markers', async () => {
    expect(await render('Hello <span># tag</span>')).toBe('Hello # tag');
  });

  it('preserves sentinel-like Unicode characters beside executable MDX', async () => {
    const input = `Literal \u2E2A0\u2E2B and \`\u2E2A0\u2E2B\` beside <X />.

<Drop title="\u2E2A0\u2E2B">before <X /> after</Drop>`;
    const output = await render(
      input,
      { X: () => 'X' },
      { excludes: [[['Drop'], '@components']] },
    );
    expect(output).toBe(
      `Literal \u2E2A0\u2E2B and \`\u2E2A0\u2E2B\` beside X.

<Drop title="\u2E2A0\u2E2B">before X after</Drop>`,
    );
  });

  it('preserves spread and quoted attributes on excluded JSX elements', async () => {
    const input = `export const props = { id: 'a' };

<Drop title='a "b" c' {...props}>before <Keep /> after</Drop>`;
    const output = await render(
      input,
      { Keep: () => 'kept' },
      { excludes: [[['Drop'], '@components']] },
    );
    expect(output).toBe(
      '<Drop title="a &#x22;b&#x22; c" {...props}>before kept after</Drop>',
    );
  });

  it('omits JSX comment expressions without introducing extra blank lines', async () => {
    const input = `Before.

{/* Keep these blocks separated without adding extra blank lines. */}

1. First item

Hello {/* inline comment */} world`;

    expect(await render(input)).toBe(
      'Before.\n\n1. First item\n\nHello  world',
    );
  });

  it('keeps block JSX elements attached to list item and blockquote prefixes', async () => {
    const Figure = ({ src, alt }: { src: string; alt: string }) => (
      <figure>
        <img src={src} alt={alt} />
      </figure>
    );

    const listInput = `- <div className="inline-content">
    <span>Click **Clear Console**</span>
    <img src="https://example.com/clear.png" alt="Clear" />
    <span>.</span>
  </div>

1. Open **Search**.

   <Figure src="https://example.com/search.png" alt="Search" />

> <Container>Quoted text</Container>`;

    const output = await render(listInput, {
      Figure,
      Container: ({ children }: { children?: ReactNode }) => (
        <div>{children}</div>
      ),
    });
    expect(output).toBe(`- Click **Clear Console**

![Clear](https://example.com/clear.png)

.

1. Open **Search**.

   ![Search](https://example.com/search.png)

> Quoted text`);
  });

  it('keeps phrasing inline in block HTML, fragments, and excluded components without &#x20;', async () => {
    expect(await render('<div><code>a</code> to <code>b</code></div>')).toBe(
      '`a` to `b`',
    );
    expect(await render('<p><code>a</code> to <code>b</code></p>')).toBe(
      '`a` to `b`',
    );
    expect(await renderSdk('<>Hello {sdkVersion} world</>')).toBe(
      'Hello 4.2.0 world',
    );
    expect(
      await render(
        `${sdkComponents}\n\n<Drop>Hello {sdkVersion} world</Drop>`,
        {},
        { excludes: [[['Drop'], '@components']] },
      ),
    ).toBe('<Drop>Hello 4.2.0 world</Drop>');
  });

  it('serializes bare phrasing runs mixed into a flow container without &#x20;', async () => {
    const injectMixedPhrasing = () => (tree: any) => {
      const container = tree.children.find(
        (node: any) =>
          node.type === 'mdxJsxFlowElement' && node.name === 'Container',
      );
      const expr = { ...container.children[1], type: 'mdxTextExpression' };
      container.children = [
        container.children[0],
        { type: 'text', value: 'Hello ' },
        expr,
        { type: 'text', value: ' world' },
        container.children[2],
      ];
    };

    const { default: Content } = await evaluate(
      `${sdkComponents}

<Container>

First paragraph.

{sdkVersion}

Last paragraph.

</Container>`,
      {
        ...jsxRuntime,
        remarkPlugins: [remarkGfm, injectMixedPhrasing, remarkSplitMdx],
      },
    );
    const output = (
      await renderToMarkdownString(createElement(Content))
    ).trim();
    expect(output).not.toContain('&#x20;');
    expect(output).toBe(
      'First paragraph.\n\nHello 4.2.0 world\n\nLast paragraph.',
    );
  });

  it('keeps adjacent block html nodes separated in flow containers', async () => {
    const injectBlockHtml = () => (tree: any) => {
      tree.children = [
        { type: 'html', value: '<div>first</div>' },
        { type: 'html', value: '<div>second</div>' },
      ];
    };

    const { default: Content } = await evaluate('placeholder', {
      ...jsxRuntime,
      remarkPlugins: [remarkGfm, injectBlockHtml, remarkSplitMdx],
    });
    const output = (
      await renderToMarkdownString(createElement(Content))
    ).trim();
    expect(output).toBe('<div>first</div>\n\n<div>second</div>');
  });

  it('preserves spaces in phrasing-only component children without encoding them', async () => {
    const Box = ({ children }: { children?: ReactNode }) => {
      expect(children).toBe(' Hello ');
      return children;
    };
    expect(await render('<Box> Hello </Box>', { Box })).toBe('Hello');
  });

  it('keeps a literal space entity in a code example', async () => {
    expect(await renderSdk('<Container>`&#x20;`</Container>')).toBe('`&#x20;`');
  });

  it('keeps padding in a native table cell out of the Markdown content', async () => {
    const input = `<table>
  <tbody>
    <tr>
      <td> Hello </td>
    </tr>
  </tbody>
</table>`;

    expect(await render(input)).toBe('| Hello |');
  });

  it('keeps whitespace encoding at real Markdown line boundaries', async () => {
    expect(await renderSdk('Hello&#x20;')).toBe('Hello&#x20;');
  });

  it('resolves the SDK inside a flow container', async () => {
    const input = `<Container>

2. **Read <ReleaseLink />** for SDK {sdkVersion}.

Next paragraph.

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "2. **Read [release notes](https://example.com/sdk/releases/4.2.0)** for SDK 4.2.0.

      Next paragraph."
    `);
  });

  it('resolves the SDK inside a root list', async () => {
    const input = `2. **Read <ReleaseLink />** for SDK {sdkVersion}.

Next paragraph.`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "2. **Read [release notes](https://example.com/sdk/releases/4.2.0)** for SDK 4.2.0.

      Next paragraph."
    `);
  });

  it('resolves the SDK inside an inline container', async () => {
    const input =
      'See <Inline>**Read <ReleaseLink />** for SDK {sdkVersion}.</Inline>';

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(
      `"See **Read [release notes](https://example.com/sdk/releases/4.2.0)** for SDK 4.2.0."`,
    );
  });

  it('keeps a div-producing link inline inside the list item', async () => {
    const input = `export const BlockLink = () => (
  <div>
    <a href={\`https://example.com/sdk/releases/\${sdkVersion}\`}>release notes</a>
  </div>
);

<Container>

2. **Read <BlockLink />** for SDK {sdkVersion}.

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(
      `"2. **Read [release notes](https://example.com/sdk/releases/4.2.0)** for SDK 4.2.0."`,
    );
  });

  it('separates adjacent authored paragraphs inside a container', async () => {
    const input = `<Container>

First paragraph.

Second paragraph.

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "First paragraph.

      Second paragraph."
    `);
  });

  it('retains paragraphs produced by a flow component', async () => {
    const input = `export const Paragraphs = () => (
  <div>
    <p>First paragraph.</p>
    <p>Second paragraph.</p>
  </div>
);

<Container>

Before.

<Paragraphs />

After.

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "Before.

      First paragraph.

      Second paragraph.



      After."
    `);
  });

  it('resolves task labels and retains their checkboxes', async () => {
    const input = `- [x] <ReleaseLink />
- [ ] {sdkVersion}`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "- [x] [release notes](https://example.com/sdk/releases/4.2.0)
      - [ ] 4.2.0"
    `);
  });

  it('keeps excluded table tags literal and resolves their retained children', async () => {
    const input = `| Content | Note |
| --- | --- |
| <Drop /> | Literal tag |
| <Drop>before <Keep /> after</Drop> | Retained child |

Download <Drop />.`;
    const components = { Keep: () => 'kept', Drop: () => 'unexpected' };
    const options: RemarkSplitMdxOptions = {
      excludes: [[['Drop'], '@components']],
    };

    const output = await render(input, components, options);
    expect(output).toMatchInlineSnapshot(`
      "| Content | Note |
      | - | - |
      | <Drop /> | Literal tag |
      | <Drop>before kept after</Drop> | Retained child |

      Download <Drop />."
    `);
  });

  it('keeps code examples literal beside executable content', async () => {
    const input = `Example: \`<ReleaseLink /> {sdkVersion}\`.

\`\`\`mdx
<ReleaseLink /> {sdkVersion}
\`\`\`

Actual: <ReleaseLink /> {sdkVersion}.`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "Example: \`<ReleaseLink /> {sdkVersion}\`.

      \`\`\`mdx
      <ReleaseLink /> {sdkVersion}
      \`\`\`

      Actual: [release notes](https://example.com/sdk/releases/4.2.0) 4.2.0."
    `);
  });

  it('preserves literal text inside native code elements', async () => {
    const input = `<Container>

The <code>&lt;A2UI&gt; &#42;value&#42; \\path {sdkVersion}</code> container.

<pre>&lt;view&gt; {sdkVersion}</pre>

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "The \`<A2UI> *value* \\path 4.2.0\` container.


      \`\`\`\`
      <view> 4.2.0
      \`\`\`\`"
    `);
  });

  it('keeps standalone native inline elements and their text on one line', async () => {
    const input = `<span>Through <code>overflow: hidden</code>, then use <strong>the <code>list</code></strong>.</span>`;

    expect(await render(input)).toBe(
      'Through `overflow: hidden`, then use **the `list`**.',
    );
  });

  it('keeps inline code and its description together inside a table cell', async () => {
    const input = `<table>
  <tbody>
    <tr>
      <td>
        <span><code>linear-gradient</code> to <code>mask-image</code></span>
      </td>
      <td>
        <span>Use <code>overflow: hidden</code> to clip content.</span>
      </td>
    </tr>
  </tbody>
</table>`;

    expect(await render(input)).toBe(
      '| `linear-gradient` to `mask-image` | Use `overflow: hidden` to clip content. |',
    );
  });

  it('preserves separate Markdown paragraphs written inside an inline tag', async () => {
    const input = `<span>

First paragraph.

Second paragraph.

</span>`;

    expect(await render(input)).toBe('First paragraph.\n\nSecond paragraph.');
  });

  it('separates a Markdown table from a flow element', async () => {
    const input = `| App | Size |
| --- | --- |
| App A | 1 MB |

<small>
  Sizes are per-page totals.
</small>`;

    const output = await render(input);
    expect(output).toMatchInlineSnapshot(`
      "| App | Size |
      | - | - |
      | App A | 1 MB |

      Sizes are per-page totals."
    `);
  });
});

// Record readable content, including known formatting limits.
describe('readable output with known formatting limits', () => {
  const components = { X: () => 'X', Y: () => 'Y' };

  it('resolves adjacent emphasis content', async () => {
    const input = '<Y/>*<X/>* b';

    const output = await render(input, components);
    expect(output).toMatchInlineSnapshot(`"Y_X_ b"`);
  });

  it('resolves content before strong punctuation', async () => {
    const input = '<Y/>**!** b';

    const output = await render(input, components);
    expect(output).toMatchInlineSnapshot(`"Y**!** b"`);
  });

  it('resolves content before a strong link', async () => {
    const input = '<Y/>**[link](https://example.com)** b';

    const output = await render(input, components);
    expect(output).toMatchInlineSnapshot(
      `"Y**[link](https://example.com)** b"`,
    );
  });

  it('resolves expressions inside adjacent emphasis', async () => {
    const input = '{<Y/>}*{<X/>}* b';

    const output = await render(input, components);
    expect(output).toMatchInlineSnapshot(`"Y_X_ b"`);
  });

  it('resolves a component after emphasis', async () => {
    const input = 'a *text*<Y/>';

    const output = await render(input, components);
    expect(output).toMatchInlineSnapshot(`"a _text_Y"`);
  });

  it('resolves a component after strong punctuation', async () => {
    const input = 'a **!**<Y/>';

    const output = await render(input, components);
    expect(output).toMatchInlineSnapshot(`"a **!**Y"`);
  });
});

describe('other nested Markdown exports', () => {
  it('resolves a heading', async () => {
    const input = '## <ReleaseLink /> {sdkVersion}';

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(
      `"## [release notes](https://example.com/sdk/releases/4.2.0) 4.2.0"`,
    );
  });

  it('resolves a blockquote inside a container', async () => {
    const input = `<Container>

> **<ReleaseLink />** {sdkVersion}

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(
      `"> **[release notes](https://example.com/sdk/releases/4.2.0)** 4.2.0"`,
    );
  });

  it('resolves a nested list', async () => {
    const input = `- SDK
  - **<ReleaseLink />** {sdkVersion}`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "- SDK
        - **[release notes](https://example.com/sdk/releases/4.2.0)** 4.2.0"
    `);
  });

  it('resolves footnote content inside a container', async () => {
    const input = `<Container>

SDK[^sdk].

[^sdk]: <ReleaseLink /> {sdkVersion}

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "SDK[^sdk].

      [^sdk]: [release notes](https://example.com/sdk/releases/4.2.0)

          4.2.0"
    `);
  });

  it('retains literal code inside a container', async () => {
    const input = `<Container>

Example: \`<ReleaseLink /> {sdkVersion}\`.

\`\`\`mdx
<ReleaseLink /> {sdkVersion}
\`\`\`

Actual: **<ReleaseLink />**.

</Container>`;

    const output = await renderSdk(input);
    expect(output).toMatchInlineSnapshot(`
      "Example: \`<ReleaseLink /> {sdkVersion}\`.

      \`\`\`mdx
      <ReleaseLink /> {sdkVersion}
      \`\`\`

      Actual: **[release notes](https://example.com/sdk/releases/4.2.0)**."
    `);
  });

  it('preserves block separators when batching root Markdown', async () => {
    const input = `# SDK

First paragraph.

- First item
- Second item

> Note.

Last paragraph.`;

    const output = await render(input);
    expect(output).toMatchInlineSnapshot(`
      "# SDK

      First paragraph.

      - First item
      - Second item

      > Note.

      Last paragraph."
    `);
  });

  it('keeps expressions between batched Markdown blocks', async () => {
    const input = `export const version = '4.2.0';

# SDK

Before.

{version}

After.

## Install`;

    const output = await render(input);
    expect(output).toMatchInlineSnapshot(`
      "# SDK

      Before.

      4.2.0

      After.

      ## Install"
    `);
  });

  it('keeps nested serializer state isolated', async () => {
    const input = `export const Container = ({ children }) => <div>{children}</div>;

export const Inline = ({ children }) => <span>{children}</span>;

export const X = () => 'X';

<Container>

Before <Inline>left **<X/>** right</Inline> after <X/>.

Next **<X/>**.

</Container>`;

    const output = await render(input);
    expect(output).toMatchInlineSnapshot(`
      "Before left **X** right after X.

      Next **X**."
    `);
  });

  it('separates flow component text from following headings and paragraphs', async () => {
    const input = `export const Label = () => 'new';

# SDK

<Label/>

Next paragraph.

<Label/>

## Install`;

    const output = await render(input);
    expect(output).toMatchInlineSnapshot(`
      "# SDK

      new

      Next paragraph.

      new

      ## Install"
    `);
  });

  it('escapes literal Markdown characters beside a component', async () => {
    const input = 'Literal \\*stars\\* and \\[brackets\\] beside <X/>.';

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(
      `"Literal \\*stars\\* and \\[brackets] beside X."`,
    );
  });

  it('escapes closing brackets inside mixed link labels', async () => {
    const input = '[Read \\[v2\\] <X/>](https://example.com)';

    const output = await render(input, { X: () => 'X' });
    expect(output).toBe('[Read \\[v2\\] X](https://example.com)');
  });

  it('escapes static table pipes beside an executable cell', async () => {
    const input = `| Example | Result |
| :--- | ---: |
| a \\| b and \`x \\| y\` | <X/> |`;

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(`
      "| Example | Result |
      | :- | -: |
      | a \\| b and \`x \\| y\` | X |"
    `);
  });

  it('preserves link destinations and titles around dynamic labels', async () => {
    const input = '[<X/>](<https://example.com/a b> "A title")';

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(
      `"[X](<https://example.com/a b> "A title")"`,
    );
  });

  it('preserves references with dynamic labels', async () => {
    const input = `[<X/>][sdk]

[sdk]: https://example.com/sdk "SDK"`;

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(`
      "[X][sdk]

      [sdk]: https://example.com/sdk "SDK""
    `);
  });

  it('indents mixed nested task lists and code blocks', async () => {
    const input = `3. Read <X/>.

   - [x] <X/>
   - [ ] Next {4}.

   \`\`\`js
   const value = 4;
   \`\`\`

4. Finish.`;

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(`
      "3. Read X.

         - [x] X
         - [ ] Next 4.

         \`\`\`js
         const value = 4;
         \`\`\`

      4. Finish."
    `);
  });

  it('prefixes each authored line in a mixed blockquote', async () => {
    const input = `> Read <X/>.
>
> Next paragraph.
>
> - One
> - {2}`;

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(`
      "> Read X.
      >
      > Next paragraph.
      >
      > - One
      > - 2"
    `);
  });

  it('keeps marker-like code literal beside repeated components', async () => {
    const input = `\`rspress00000000000000000000000000000000mdx0end\`

Actual: <X/> <X/> <X/> <X/> <X/> <X/> <X/> <X/> <X/> <X/> <X/> <X/>`;

    const output = await render(input, { X: () => 'X' });
    expect(output).toMatchInlineSnapshot(`
      "\`rspress00000000000000000000000000000000mdx0end\`

      Actual: X X X X X X X X X X X X"
    `);
  });
});

describe('component execution and filters', () => {
  const filterCases: { name: string; options: RemarkSplitMdxOptions }[] = [
    { name: 'excludes', options: { excludes: [[['Drop'], '@components']] } },
    {
      name: 'includes',
      options: { includes: [[['Container', 'Keep'], '@components']] },
    },
    {
      name: 'excludes take precedence',
      options: {
        includes: [[['Container', 'Keep', 'Drop'], '@components']],
        excludes: [[['Drop'], '@components']],
      },
    },
  ];

  it.each(filterCases)(
    'executes retained children once with $name',
    async ({ options }) => {
      const input = `<Container>

Before <Drop>left <Keep /> right</Drop> after.

</Container>`;
      const calls: string[] = [];
      const Container = ({ children }: { children?: ReactNode }) => (
        <div>{children}</div>
      );
      const Keep = () => {
        calls.push('Keep');
        return 'kept';
      };
      const Drop = () => {
        calls.push('Drop');
        return 'unexpected';
      };

      const output = await render(input, { Container, Keep, Drop }, options);
      expect(output).toMatchInlineSnapshot(
        `"Before <Drop>left kept right</Drop> after."`,
      );
      expect(calls).toEqual(['Keep']);
    },
  );

  it('preserves the only JSX child of a component', async () => {
    const input = `<Only>
  <Button>copy-link</Button>
</Only>`;
    const Only = ({ children }: { children?: ReactNode }) =>
      Children.only(children);
    const Button = ({ children }: { children?: ReactNode }) => (
      <button>{children}</button>
    );

    const output = await render(input, { Only, Button });
    expect(output).toMatchInlineSnapshot(`"copy-link"`);
  });

  it('executes nested components once with Context and Hooks', async () => {
    const input = `<Provider>

Read **<Read/>** for SDK.

</Provider>`;
    const Value = createContext('default');
    const calls: string[] = [];
    const Provider = ({ children }: { children?: ReactNode }) => (
      <Value.Provider value="provided">{children}</Value.Provider>
    );
    const Read = () => {
      const value = useContext(Value);
      const [suffix] = useState('!');
      calls.push(value);
      return value + suffix;
    };

    const output = await render(input, { Provider, Read });
    expect(output).toMatchInlineSnapshot(`"Read **provided!** for SDK."`);
    expect(calls).toEqual(['provided']);
  });
});

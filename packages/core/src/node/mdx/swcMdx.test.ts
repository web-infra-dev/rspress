import { createProcessor } from '@mdx-js/mdx';
import { describe, expect, it, rs } from '@rstest/core';
import { parseSync as parseActual } from '@swc-next/parser' with {
  rstest: 'importActual',
};
import { parseSync } from '@swc-next/parser';
import { nativeMdx } from './nativeMdx';
import { createMDXOptions } from './options';
import { compile } from './processor';

rs.mock('@swc-next/parser', () => ({ parseSync: rs.fn(parseActual) }));

const base = {
  filepath: '/docs/index.mdx',
  docDirectory: '/docs',
  config: null,
  routeService: null,
  pluginDriver: null,
};

describe('SWC Next MDX parsing', () => {
  for (const isSsgMd of [false, true]) {
    it(`parses ESM, JSX attributes, spreads and expressions (isSsgMd=${isSsgMd})`, async () => {
      const source = [
        'import {',
        '  Button',
        "} from './ui.js'",
        '',
        "export const props = { id: 'test' }",
        '',
        '<Button {...props} value={{ count: 1 }} />',
        '',
        'Hello {props.id ?? <span />}',
      ].join('\n');
      rs.mocked(parseSync).mockClear();
      const output = await compile({ ...base, source, isSsgMd });
      expect(output).toContain('Button');
      const inputs = rs.mocked(parseSync).mock.calls.map(([value]) => value);
      expect(inputs.some(value => value.includes("from './ui.js'"))).toBe(true);
      expect(inputs.some(value => value.includes('...props'))).toBe(true);
      expect(inputs.some(value => value.includes('count: 1'))).toBe(true);
      expect(inputs.some(value => value.includes('props.id ??'))).toBe(true);
    });
  }

  it('preserves UTF-16 offsets for comments and parenthesized expressions', async () => {
    const source = '# 标题 🎉\n\nHello {/* note */ (user.name)}';
    const processor = createProcessor(await createMDXOptions(base));
    const root = processor.parse(source);
    const offset = source.indexOf('user.name');
    const comment = source.indexOf('/*');
    expect(root.children[1]).toMatchObject({
      children: [
        { type: 'text' },
        {
          type: 'mdxTextExpression',
          data: {
            estree: {
              body: [
                {
                  expression: {
                    type: 'MemberExpression',
                    range: [offset, offset + 9],
                  },
                },
              ],
              comments: [
                {
                  type: 'Block',
                  value: ' note ',
                  range: [comment, comment + 10],
                },
              ],
            },
          },
        },
      ],
    });
  });

  it('rejects invalid JS with the MDX location', async () => {
    const processor = createProcessor(await createMDXOptions(base));
    expect(() => processor.parse('# A\n\n{a + }')).toThrow(
      expect.objectContaining({
        message: expect.stringContaining('SWC Next'),
        line: 3,
      }),
    );
    expect(() => processor.parse('{a); (b}')).toThrow();
  });

  it('keeps braces literal in Markdown', async () => {
    const processor = createProcessor(
      await createMDXOptions({ ...base, filepath: '/docs/page.md' }),
    );
    expect(processor.parse('Hello {a + }').children[0]).toMatchObject({
      children: [{ type: 'text', value: 'Hello {a + }' }],
    });
  });

  it('preserves GFM, nested JSX and code positions', async () => {
    const source = [
      '# 标题 🎉',
      '',
      '<Panel>',
      '',
      '- **strong**',
      '- [item](/item)',
      '',
      '</Panel>',
      '',
      '| a | b |',
      '| - | - |',
      '| x | y |',
      '',
      '```js title="file.js"',
      'hello()',
      '```',
    ].join('\n');
    const options = await createMDXOptions(base);
    const original = createProcessor({
      ...options,
      remarkPlugins: options.remarkPlugins?.filter(
        plugin => plugin !== nativeMdx,
      ),
    });
    expect(createProcessor(options).parse(source)).toEqual(
      original.parse(source),
    );
  });
});

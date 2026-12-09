import { describe, expect, it } from '@rstest/core';
import { compile } from '../../processor';
import {
  CODE_BLOCK_ICON_THEME_SOURCE,
  INTERNAL_CODE_BLOCK_ICON_PROP,
  resolveFilenameIconExport,
} from './add-filename';

function compileSource(
  source: string,
  config: Parameters<typeof compile>[0]['config'] = null,
) {
  return compile({
    source,
    docDirectory: '/docs',
    filepath: '/docs/index.mdx',
    config,
    pluginDriver: null,
    routeService: null,
  });
}

function compileBlock(meta: string, lang = 'js') {
  return compileSource(`~~~${lang} ${meta}\nconst greeting = 'hello';\n~~~`);
}

describe('code block filename', () => {
  it.each([
    [
      "filename='src/My Folder/INDEX.TS'",
      'js',
      'src/My Folder/INDEX.TS',
      'IconCodeTypeScript',
    ],
    [
      'filename=src/types.d.ts',
      'ts',
      'src/types.d.ts',
      'IconCodeTypeScriptDef',
    ],
    [
      'filename=`configs/package.json`',
      'diff',
      'configs/package.json',
      'IconCodeNode',
    ],
    [
      'filename=rspress.config.ts',
      'diff',
      'rspress.config.ts',
      'IconCodeRstack',
    ],
    ['filename=pnpm-workspace.yaml', 'yaml', 'pnpm-workspace.yaml', 'IconPnpm'],
    ['filename=Cargo.toml', 'toml', 'Cargo.toml', 'IconCodeToml'],
    ['filename=scripts/deploy', 'bash', 'scripts/deploy', 'IconCodeShell'],
    ['filename=scripts/manage', 'py', 'scripts/manage', 'IconCodePython'],
  ])(
    'emits a tree-shakeable theme icon import for %s (%s)',
    async (meta, lang, filename, iconExport) => {
      const output = await compileBlock(meta, lang);
      expect(output).toContain(`filename: "${filename}"`);
      expect(output).toContain(
        `import {${iconExport} as _rpCodeIcon0} from "${CODE_BLOCK_ICON_THEME_SOURCE}";`,
      );
      expect(output).toContain('titleIcon: _rpCodeIcon0');
      expect(output).not.toContain('data:image/svg+xml');
      expect(output).not.toContain(INTERNAL_CODE_BLOCK_ICON_PROP);
      expect(output).not.toContain('IconCodeJavaScript');
    },
  );

  it('deduplicates repeated icon imports within the same file', async () => {
    const output = await compileSource(`
\`\`\`ts filename="src/a.ts"
export const a = 1;
\`\`\`

\`\`\`ts filename="src/b.ts"
export const b = 2;
\`\`\`
`);
    const imports =
      output.match(
        /import \{IconCodeTypeScript as _rpCodeIcon0\} from "@rspress\/core\/theme";/g,
      ) ?? [];
    expect(imports).toHaveLength(1);
    const titleIcons = output.match(/titleIcon: _rpCodeIcon0/g) ?? [];
    expect(titleIcons).toHaveLength(2);
  });

  it('omits compile-time titleIcon when neither filename nor lang matches so UI falls back to IconCodeFile', async () => {
    const output = await compileBlock('filename=config/constructor', 'txt');
    expect(output).toContain('filename: "config/constructor"');
    expect(output).not.toContain('titleIcon');
    expect(output).not.toContain('_rpCodeIcon');
    expect(output).not.toContain(INTERNAL_CODE_BLOCK_ICON_PROP);
  });

  it('resolves exact filename, extension, and Shiki lang fallback in order', () => {
    expect(resolveFilenameIconExport('pyproject.toml', 'toml')).toBe(
      'IconCodePython',
    );
    expect(resolveFilenameIconExport('Cargo.toml', 'toml')).toBe(
      'IconCodeToml',
    );
    expect(resolveFilenameIconExport('tsconfig.app.json', 'json')).toBe(
      'IconCodeTsConfig',
    );
    expect(resolveFilenameIconExport('docker-compose.yml', 'yaml')).toBe(
      'IconCodeDocker',
    );
    expect(resolveFilenameIconExport('scripts/deploy', 'zsh')).toBe(
      'IconCodeShell',
    );
    expect(resolveFilenameIconExport('scripts/deploy', 'shell')).toBe(
      'IconCodeShell',
    );
    expect(resolveFilenameIconExport('config/constructor', 'ts')).toBe(
      'IconCodeTypeScript',
    );
    expect(
      resolveFilenameIconExport('config/example.unknown', 'txt'),
    ).toBeUndefined();
  });

  it.each([
    '',
    'filename=""',
    'filename="   "',
    'title="Example filename=src/index.ts here"',
  ])('does not emit filename or icon for %j', async meta => {
    const output = await compileBlock(meta);
    expect(output).not.toContain('filename:');
    expect(output).not.toContain('titleIcon');
    expect(output).not.toContain('_rpCodeIcon');
    expect(output).not.toContain(INTERNAL_CODE_BLOCK_ICON_PROP);
  });

  it('preserves title when filename is whitespace-only', async () => {
    const output = await compileBlock('title="Fallback" filename="   "');
    expect(output).toContain('title: "Fallback"');
    expect(output).not.toContain('filename:');
    expect(output).not.toContain('titleIcon');
  });
});

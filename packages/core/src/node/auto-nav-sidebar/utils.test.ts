import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@rstest/core';
import { extractInfoFromFrontmatterWithAbsolutePath } from './utils';

describe('extractInfoFromFrontmatterWithAbsolutePath', () => {
  let docsDir: string;

  beforeAll(async () => {
    docsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rspress-sidebar-info-'));
  });

  afterAll(async () => {
    await fs.rm(docsDir, { recursive: true, force: true });
  });

  async function getTitle(content: string) {
    const filePath = path.join(docsDir, 'quick-start.md');
    await fs.writeFile(filePath, content);
    const { title } = await extractInfoFromFrontmatterWithAbsolutePath(
      filePath,
      docsDir,
    );
    return title;
  }

  const shellBlock = '```bash\n# Install dependencies\n\npnpm install\n```\n';

  it('uses the h1 when text follows it without a blank line', async () => {
    const content = `# Getting started\nFollow these steps.\n\n${shellBlock}`;
    expect(await getTitle(content)).toBe('Getting started');
    expect(await getTitle(content.replaceAll('\n', '\r\n'))).toBe(
      'Getting started',
    );
    expect(await getTitle(`---\ntag: new\n---\n${content}`)).toBe(
      'Getting started',
    );
  });

  it('ignores comments in code blocks', async () => {
    expect(await getTitle(shellBlock)).toBe('quick-start');
    expect(await getTitle(`\`\`${shellBlock}\`\`\n`)).toBe('quick-start');
    expect(await getTitle(`${shellBlock}\n# Getting started\n\nText\n`)).toBe(
      'Getting started',
    );
  });

  it('ignores comments in frontmatter', async () => {
    const frontmatter = '---\n# Shown in the sidebar\ntag: new\n---\n';
    const long = `---\n# Shown in the sidebar\ndescription: ${'a'.repeat(2048)}\n---\n`;
    for (const content of [
      frontmatter,
      frontmatter.replaceAll('\n', '\r\n'),
      long,
    ]) {
      expect(await getTitle(content)).toBe('quick-start');
      expect(await getTitle(`${content}\n# Getting started\n`)).toBe(
        'Getting started',
      );
    }
  });

  it('reads an h1 that spans two chunks or ends the file', async () => {
    const padding = `${'a'.repeat(2040)}\n\n`;
    expect(await getTitle(`${padding}# Getting started\n\nText\n`)).toBe(
      'Getting started',
    );
    expect(await getTitle('# Getting started')).toBe('Getting started');
  });
});

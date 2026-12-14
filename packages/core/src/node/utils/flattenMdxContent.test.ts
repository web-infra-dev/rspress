import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { flattenMdxContent } from './flattenMdxContent';

describe('flattenMdxContent', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rspress-flatten-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('should inline an import whose identifier contains `$`', async () => {
    fs.writeFileSync(path.join(dir, 'a.mdx'), 'inlined');
    const main = path.join(dir, 'main.mdx');
    const content = "import $Comp from './a.mdx';\n\n<$Comp />\n";

    const { flattenContent } = await flattenMdxContent(content, main, {});

    expect(flattenContent).not.toContain('import');
    expect(flattenContent).toContain('inlined');
  });

  it('should inline an import whose path contains regex characters', async () => {
    fs.mkdirSync(path.join(dir, '(group)'));
    fs.writeFileSync(path.join(dir, '(group)', 'a.mdx'), 'inlined');
    const main = path.join(dir, 'main.mdx');
    const content = "import Comp from './(group)/a.mdx';\n\n<Comp />\n";

    const { flattenContent } = await flattenMdxContent(content, main, {});

    expect(flattenContent).not.toContain('import');
    expect(flattenContent).toContain('inlined');
  });
});

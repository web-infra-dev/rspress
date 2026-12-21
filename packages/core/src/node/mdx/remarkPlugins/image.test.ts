import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, rs } from '@rstest/core';
import { compile } from '../processor';
import { createImageSizeLoader } from './image';

const pngHeader = Buffer.from(
  '89504e470d0a1a0a0000000d494844520000087c000002d4',
  'hex',
);

describe('mdx', () => {
  it('transforms relative image paths', async () => {
    const result = await compile({
      source: `
![alt1](./test3.jpg)

<img src="./test4.png" alt="alt2" />
`,

      docDirectory: '/usr/rspress-project/docs',
      filepath: '/usr/rspress-project/docs/index.mdx',
      config: null,
      pluginDriver: null,
      routeService: null,
    });
    expect(result).toMatchSnapshot();
  });
});

describe('checkDeadImages', () => {
  let docDir: string;
  let origNodeEnv: string | undefined;

  beforeAll(() => {
    docDir = mkdtempSync(path.join(tmpdir(), 'rspress-test-'));
    mkdirSync(path.join(docDir, 'public'), { recursive: true });
    writeFileSync(path.join(docDir, 'existing.png'), '');
    writeFileSync(path.join(docDir, 'public', 'logo.png'), '');
    origNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
  });

  afterAll(() => {
    process.env.NODE_ENV = origNodeEnv;
    rmSync(docDir, { recursive: true });
  });

  it('existing absolute image', async () => {
    const result = await compile({
      source: '![alt](/logo.png)',
      docDirectory: docDir,
      filepath: path.join(docDir, 'index.mdx'),
      config: null,
      pluginDriver: null,
      routeService: null,
    });
    expect(result).toBeDefined();
  });

  it('missing absolute image', async () => {
    await expect(
      compile({
        source: '![alt](/missing.png)',
        docDirectory: docDir,
        filepath: path.join(docDir, 'index.mdx'),
        config: null,
        pluginDriver: null,
        routeService: null,
      }),
    ).rejects.toThrow('Dead image found');
  });

  it('existing relative image', async () => {
    const result = await compile({
      source: '![alt](./existing.png)',
      docDirectory: docDir,
      filepath: path.join(docDir, 'index.mdx'),
      config: null,
      pluginDriver: null,
      routeService: null,
    });
    expect(result).toBeDefined();
  });

  it('missing relative image', async () => {
    await expect(
      compile({
        source: '![alt](./missing.png)',
        docDirectory: docDir,
        filepath: path.join(docDir, 'index.mdx'),
        config: null,
        pluginDriver: null,
        routeService: null,
      }),
    ).rejects.toThrow('Dead image found');
  });

  it('external image', async () => {
    const result = await compile({
      source: '![alt](https://example.com/image.png)',
      docDirectory: docDir,
      filepath: path.join(docDir, 'index.mdx'),
      config: null,
      pluginDriver: null,
      routeService: null,
    });
    expect(result).toBeDefined();
  });
});

describe('addDimensions', () => {
  let docDirectory: string;

  beforeAll(() => {
    docDirectory = mkdtempSync(path.join(tmpdir(), 'rspress-image-size-'));
    mkdirSync(path.join(docDirectory, 'public'));
    writeFileSync(path.join(docDirectory, 'image.png'), pngHeader);
    writeFileSync(path.join(docDirectory, 'public', 'image.png'), pngHeader);
  });

  afterAll(() => {
    rmSync(docDirectory, { recursive: true });
  });

  const build = (
    source: string,
    options: Partial<Parameters<typeof compile>[0]> = {},
  ) =>
    compile({
      source,
      filepath: path.join(docDirectory, 'index.mdx'),
      docDirectory,
      config: { markdown: { image: { addDimensions: true } } },
      pluginDriver: null,
      routeService: null,
      ...options,
    });

  it('adds dimensions to relative and public images and tracks local dependencies', async () => {
    const addDependency = rs.fn();
    const result = await build(
      `
![relative](./image.png)

![public](/image.png?version=1)

<img src="/image.png" alt="jsx" />
`,
      { addDependency },
    );

    expect(result).toMatch(
      /alt: "relative",\s*src: image0,\s*width: "2172",\s*height: "724"/,
    );
    expect(result).toMatch(
      /src: "\/image.png\?version=1",\s*alt: "public",\s*width: "2172",\s*height: "724"/,
    );
    expect(result).toMatch(/alt: "jsx",\s*width: "2172",\s*height: "724"/);
    expect(addDependency).toHaveBeenCalledWith(
      path.join(docDirectory, 'image.png'),
    );
    expect(addDependency).toHaveBeenCalledWith(
      path.join(docDirectory, 'public/image.png'),
    );
  });

  it('preserves explicit dimensions and skips dynamic sources and spread props', async () => {
    const addDependency = rs.fn();
    const result = await build(
      `
<img src="/image.png" width={100} />
<img src={props.image} />
<img src="/image.png" {...props.image} />
`,
      { addDependency },
    );

    expect(result).toContain('width: 100');
    expect(result).not.toContain('height:');
    expect(addDependency).not.toHaveBeenCalled();
  });

  it('refreshes local dimensions after the compilation cache is cleared', async () => {
    const filename = path.join(docDirectory, 'public/replaced.png');
    const source = '![replaced](/replaced.png)';
    const imageSizeLoader = createImageSizeLoader(true)!;
    writeFileSync(filename, pngHeader);
    expect(await build(source, { imageSizeLoader })).toContain('width: "2172"');

    const updated = Buffer.from(pngHeader);
    updated.writeUInt32BE(1086, 16);
    writeFileSync(filename, updated);
    imageSizeLoader.clear();

    expect(await build(source, { imageSizeLoader })).toContain('width: "1086"');
  });

  it('reads allowlisted remote images once across files and cancels after the header', async () => {
    const url = 'https://cdn.example.com/image.png';
    const cancel = rs.fn();
    const timeout = rs.spyOn(AbortSignal, 'timeout');
    const fetch = rs.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(pngHeader.subarray(0, 16));
              controller.enqueue(pngHeader.subarray(16));
            },
            cancel,
          }),
        ),
    );
    const imageSizeLoader = createImageSizeLoader({
      remote: { origins: ['https://cdn.example.com'], timeout: 500 },
    });

    try {
      const [markdown, jsx, other] = await Promise.all([
        build(`![remote](${url}#fragment)`, { imageSizeLoader }),
        build(`<img src="${url}" />`, {
          imageSizeLoader,
          filepath: path.join(docDirectory, 'other.mdx'),
        }),
        build('![other](https://other.example.com/image.png)', {
          imageSizeLoader,
        }),
      ]);

      expect(markdown).toMatch(/width: "2172",\s*height: "724"/);
      expect(jsx).toMatch(/width: "2172",\s*height: "724"/);
      expect(other).not.toContain('width:');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(
        new URL(url),
        expect.objectContaining({ redirect: 'error' }),
      );
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(timeout).toHaveBeenCalledWith(500);
    } finally {
      fetch.mockRestore();
      timeout.mockRestore();
    }
  });

  it('keeps failed images unchanged and never probes during Markdown export', async () => {
    const fetch = rs
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('offline'));
    const config = {
      markdown: {
        image: {
          addDimensions: { remote: { origins: ['https://cdn.example.com'] } },
        },
      },
    };
    const source = '![remote](https://cdn.example.com/image.png)';
    try {
      const markdown = await build(source, { config, isSsgMd: true });
      expect(markdown).not.toContain('width:');
      expect(fetch).not.toHaveBeenCalled();
      const html = await build(source, { config });
      expect(html).toContain('https://cdn.example.com/image.png');
      expect(html).not.toContain('width:');
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      fetch.mockRestore();
    }
  });

  it('uses known remote dimensions without fetching or enabling a remote origin', async () => {
    const url = 'https://cdn.example.com/image.png';
    const fetch = rs
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('offline'));
    try {
      const result = await build(
        `![known](${url}#fragment)\n\n![unknown](${url}?v=2)`,
        {
          config: {
            markdown: {
              image: {
                addDimensions: {
                  sizes: { [url]: { width: 2172, height: 724 } },
                },
              },
            },
          },
        },
      );
      expect(result).toMatch(/alt: "known",\s*width: "2172",\s*height: "724"/);
      expect(result).toMatch(/alt: "unknown"\s*\}/);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it('limits concurrent probes and releases slots after failures', async () => {
    const origin = 'https://cdn.example.com';
    const imageSizeLoader = createImageSizeLoader({
      remote: { origins: [origin] },
    })!;
    const { promise: gate, resolve: release } = Promise.withResolvers<void>();
    const { promise: slotsFull, resolve: fillSlots } =
      Promise.withResolvers<void>();
    let active = 0;
    let peak = 0;
    const fetch = rs
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async url => {
        active += 1;
        peak = Math.max(peak, active);
        if (active === 8) fillSlots();
        try {
          await gate;
          if (String(url).endsWith('/0.png')) throw new Error('offline');
          return new Response(pngHeader);
        } finally {
          active -= 1;
        }
      });

    try {
      const probes = Array.from({ length: 12 }, (_, index) =>
        imageSizeLoader.get(`${origin}/${index}.png`, undefined),
      );
      await slotsFull;
      expect(fetch).toHaveBeenCalledTimes(8);
      release();
      const results = await Promise.all(probes);
      expect(results[0]).toBeNull();
      expect(results.slice(1).map(result => result?.width)).toEqual(
        Array(11).fill(2172),
      );
      expect(fetch).toHaveBeenCalledTimes(12);
      expect(peak).toBe(8);
    } finally {
      release();
      fetch.mockRestore();
    }
  });
});

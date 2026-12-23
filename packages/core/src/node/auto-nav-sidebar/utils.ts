import fs from 'node:fs/promises';
import path from 'node:path';
import { extractTextAndId, loadFrontMatter } from '@rspress/shared/node-utils';
import { createError } from '../utils';

export async function pathExists(path: string): Promise<boolean> {
  try {
    await fs.access(path);
    return true;
  } catch {
    return false;
  }
}

export async function readJson<T = unknown>(path: string): Promise<T> {
  const raw = await fs.readFile(path, 'utf8');

  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : 'Unknown JSON parse error';
    throw createError(
      `[auto-nav-sidebar] Failed to parse JSON file "${path}": ${detail}`,
    );
  }
}

/**
 * Find the text of the first h1 in Markdown content, ignoring `#` comments in
 * fenced code blocks. The last line is skipped, as it may still be incomplete.
 */
function findH1(content: string): string | undefined {
  let fence = '';
  for (const line of content.split('\n').slice(0, -1)) {
    const [, marker = '', info = ''] =
      line.match(/^\s*(`{3,}(?!.*`)|~{3,})(.*)/) ?? [];
    if (fence) {
      if (marker.startsWith(fence) && !info.trim()) {
        fence = '';
      }
    } else if (marker) {
      fence = marker;
    } else {
      const h1 = line.match(/^#\s+(.*)/)?.[1].trim();
      if (h1) {
        return h1;
      }
    }
  }
  return undefined;
}

export async function extractInfoFromFrontmatterWithAbsolutePath(
  absolutePath: string,
  rootDir: string,
): Promise<{
  title: string;
  overviewHeaders: number[] | undefined;
  context: string | undefined;
  icon: string | undefined;
  tag: string | undefined;
  description: string | undefined;
}> {
  const fileHandle = await fs.open(absolutePath, 'r');
  try {
    const buffer = Buffer.alloc(2048); // 2KB buffer
    let content = '';
    let bytesRead = 0;
    let hasFrontmatter = false;
    let frontmatterEnd = -1;
    let h1: string | undefined;
    let frontmatter: any = {};

    // Read file in chunks
    do {
      const result = await fileHandle.read(buffer, 0, buffer.length, bytesRead);
      if (result.bytesRead === 0) break;

      content += buffer.subarray(0, result.bytesRead).toString('utf-8');
      bytesRead += result.bytesRead;

      // Check for frontmatter on first chunk
      if (bytesRead <= buffer.length) {
        if (content.startsWith('---')) {
          hasFrontmatter = true;
          const secondDelimiter = content.indexOf('\n---\n', 4);
          if (secondDelimiter !== -1) {
            frontmatterEnd = secondDelimiter + 5;
            const { frontmatter: fm } = loadFrontMatter(
              content.slice(0, frontmatterEnd + 100),
              absolutePath,
              rootDir,
            );
            frontmatter = fm;
          }
        } else {
          hasFrontmatter = false;
        }
      }

      // Look for h1 header
      if (!h1 && (!hasFrontmatter || frontmatterEnd > -1)) {
        h1 = findH1(content.slice(Math.max(frontmatterEnd, 0)));
      }

      // For Perf, early return conditions
      if (hasFrontmatter && frontmatterEnd > -1 && h1) {
        // Found both frontmatter and h1
        break;
      }
      if (!hasFrontmatter && h1) {
        // No frontmatter but found h1
        break;
      }
      if (hasFrontmatter && frontmatterEnd > -1 && bytesRead > 16384) {
        // Found frontmatter but no h1 after reasonable search
        break;
      }
    } while (bytesRead < 65536); // Max 64KB search limit

    let body = content.slice(Math.max(frontmatterEnd, 0));

    // If we still don't have frontmatter but expected it, parse what we have
    if (hasFrontmatter && frontmatterEnd === -1) {
      const { frontmatter: fm, emptyLinesSource } = loadFrontMatter(
        content,
        absolutePath,
        rootDir,
      );
      frontmatter = fm;
      body = emptyLinesSource;
    }

    if (!h1) {
      h1 = findH1(`${body}\n`);
    }

    const fileNameWithoutExt = path.basename(
      absolutePath,
      path.extname(absolutePath),
    );

    return {
      title: extractTextAndId(frontmatter.title || h1 || fileNameWithoutExt)[0],
      overviewHeaders: frontmatter.overviewHeaders,
      context: frontmatter.context,
      icon: frontmatter.icon,
      tag: frontmatter.tag,
      description: frontmatter.description,
    };
  } finally {
    await fileHandle.close();
  }
}

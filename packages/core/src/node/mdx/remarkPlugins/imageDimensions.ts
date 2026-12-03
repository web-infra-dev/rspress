import type { MarkdownOptions } from '@rspress/shared';

type ImageDimensions = { width: number; height: number };
type ImageOptions = NonNullable<MarkdownOptions['image']>;

const MAX_HEADER_BYTES = 512 * 1024;
const DEFAULT_REMOTE_TIMEOUT = 3_000;
const PROBE_CONCURRENCY = 8;

async function probeRemoteImage(
  url: URL,
  timeout: number,
): Promise<ImageDimensions | null> {
  const { imageSize } = await import('@fumari/image-size');
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  });
  const { body } = response;
  if (!response.ok || !body) {
    await body?.cancel();
    return null;
  }

  let header: Uint8Array = new Uint8Array();
  let length = 0;
  for await (const chunk of body) {
    const bytes = chunk.subarray(0, MAX_HEADER_BYTES - length);
    const end = length + bytes.length;
    if (length === 0) {
      header = bytes;
    } else {
      if (end > header.length) {
        const grown = new Uint8Array(
          Math.min(MAX_HEADER_BYTES, Math.max(end, header.length * 2)),
        );
        grown.set(header.subarray(0, length));
        header = grown;
      }
      header.set(bytes, length);
    }
    length = end;

    const size = imageSize(header.subarray(0, length));
    if (size || length === MAX_HEADER_BYTES) {
      return size;
    }
  }
  return null;
}

export function createImageSizeLoader(options: ImageOptions['addDimensions']) {
  if (!options) {
    return undefined;
  }

  const remoteOptions =
    typeof options === 'object' ? options.remote : undefined;
  const origins = new Set(remoteOptions?.origins);
  const timeout = remoteOptions?.timeout ?? DEFAULT_REMOTE_TIMEOUT;
  const cache = new Map<string, Promise<ImageDimensions | null>>();
  const queue = new Set<() => void>();
  let active = 0;

  async function acquireSlot() {
    if (active < PROBE_CONCURRENCY) {
      active += 1;
    } else {
      await new Promise<void>(resolve => queue.add(resolve));
    }
  }

  async function probeImage(remote: URL | null, key: string) {
    await acquireSlot();
    try {
      if (remote) {
        return await probeRemoteImage(remote, timeout);
      }
      const { probe } = await import('@fumari/image-size');
      return await probe(key);
    } catch {
      return null;
    } finally {
      const next = queue.values().next().value;
      if (next) {
        queue.delete(next);
        next();
      } else {
        active -= 1;
      }
    }
  }

  return {
    clear: () => cache.clear(),
    get(
      url: string,
      localPath: string | undefined,
      addDependency?: (file: string) => void,
    ) {
      let remote: URL | null = null;
      if (localPath) {
        addDependency?.(localPath);
      } else {
        if (origins.size === 0 || !/^https?:\/\//i.test(url)) {
          return;
        }
        remote = URL.parse(url);
        if (
          !remote ||
          remote.username ||
          remote.password ||
          !origins.has(remote.origin)
        ) {
          return;
        }
        remote.hash = '';
      }

      const key = remote?.href ?? localPath;
      if (!key) {
        return;
      }
      let result = cache.get(key);
      if (!result) {
        result = probeImage(remote, key);
        cache.set(key, result);
      }
      return result;
    },
  };
}

export type ImageSizeLoader = NonNullable<
  ReturnType<typeof createImageSizeLoader>
>;

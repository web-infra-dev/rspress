import { bundledLanguagesInfo, type ShikiTransformer } from 'shiki';
import { getCodeBlockMetaValue } from '../../codeBlockMeta';
import codeBlockIconsManifest from './codeBlockIcons.json';

export const SHIKI_TRANSFORMER_ADD_FILENAME = 'shiki-transformer:add-filename';
export const CODE_BLOCK_ICON_THEME_SOURCE = '@rspress/core/theme';
export const INTERNAL_CODE_BLOCK_ICON_PROP = '__rspressCodeBlockIcon';

interface CodeBlockIconsManifest {
  fileNames: Record<string, string>;
  fileExtensions: Record<string, string>;
  languageIds: Record<string, string>;
}

const manifest: CodeBlockIconsManifest = codeBlockIconsManifest;

// Map Shiki language aliases (e.g. "ts" -> "typescript", "bash" -> "shellscript")
// to canonical language IDs lazily on first lang fallback lookup.
let languageAliasToId: Map<string, string> | undefined;

function normalizeShikiLanguageId(lang: string): string {
  if (!languageAliasToId) {
    languageAliasToId = new Map<string, string>();
    for (const info of bundledLanguagesInfo) {
      const canonicalId = info.id.toLowerCase();
      languageAliasToId.set(canonicalId, canonicalId);
      if (info.aliases) {
        for (const alias of info.aliases) {
          languageAliasToId.set(alias.toLowerCase(), canonicalId);
        }
      }
    }
  }
  const normalized = lang.trim().toLowerCase();
  return languageAliasToId.get(normalized) ?? normalized;
}

function getOwnValue(
  record: Record<string, string>,
  key: string,
): string | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/**
 * Resolve a built-in `@rspress/core/theme` icon export name using VS Code's
 * File Icon Theme resolution order:
 * 1. Exact filename (`fileNames`)
 * 2. Compound / single extension (`fileExtensions`)
 * 3. Code block language fallback (`languageIds`, normalized via Shiki)
 *
 * Returns `undefined` when unmatched so the UI layer falls back to `IconCodeFile`
 * (or a user-provided custom mapping in `codeBlockIcons`).
 */
export function resolveFilenameIconExport(
  filename: string,
  lang?: string,
): string | undefined {
  const basename = (
    filename
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() ?? ''
  ).toLowerCase();

  const fileNameMatch = getOwnValue(manifest.fileNames, basename);
  if (fileNameMatch) {
    return fileNameMatch;
  }

  for (
    let dot = basename.indexOf('.');
    dot !== -1;
    dot = basename.indexOf('.', dot + 1)
  ) {
    const extension = basename.slice(dot + 1);
    const extMatch = getOwnValue(manifest.fileExtensions, extension);
    if (extMatch) {
      return extMatch;
    }
  }

  if (lang) {
    const languageId = normalizeShikiLanguageId(lang);
    const langMatch = getOwnValue(manifest.languageIds, languageId);
    if (langMatch) {
      return langMatch;
    }
  }

  return undefined;
}

/**
 * @private compile-time only
 */
export function transformerAddFilename(): ShikiTransformer {
  return {
    name: SHIKI_TRANSFORMER_ADD_FILENAME,
    pre(pre) {
      const filename = getCodeBlockMetaValue(
        this.options.meta?.__raw,
        'filename',
      )?.trim();
      if (filename) {
        const iconExport = resolveFilenameIconExport(
          filename,
          this.options.lang,
        );
        pre.properties = {
          ...pre.properties,
          filename,
          ...(iconExport
            ? { [INTERNAL_CODE_BLOCK_ICON_PROP]: iconExport }
            : {}),
        };
      }
    },
  };
}

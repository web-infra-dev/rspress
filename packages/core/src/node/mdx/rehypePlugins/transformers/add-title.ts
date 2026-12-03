import type { ShikiTransformer } from 'shiki';
import { getCodeBlockMetaValue } from '../../codeBlockMeta';

export const SHIKI_TRANSFORMER_ADD_TITLE = 'shiki-transformer:add-title';

/**
 * @private compile-time only
 */
export function transformerAddTitle(): ShikiTransformer {
  return {
    name: SHIKI_TRANSFORMER_ADD_TITLE,
    pre(pre) {
      const title = getCodeBlockMetaValue(this.options.meta?.__raw, 'title');
      if (title) {
        pre.properties = {
          ...pre.properties,
          title,
        };
      }
      return pre;
    },
  };
}

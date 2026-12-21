import { useLang } from '@rspress/core/runtime';
import { ToolStack as BaseToolStack } from '@rstackjs/doc-ui/tool-stack';
import styles from './ToolStack.module.scss';

export function ToolStack() {
  const lang = useLang();
  return (
    <div className={styles.root}>
      <BaseToolStack lang={lang === 'zh' ? 'zh' : 'en'} current="rspress" />
    </div>
  );
}

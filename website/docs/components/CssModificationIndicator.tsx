import { useLang } from '@rspress/core/runtime';
import { useCssModification } from './CssModificationContext';
import { FloatingToolbar } from './FloatingToolbar';
import styles from './FloatingToolbar.module.scss';

const TEXT = {
  en: {
    modified: 'CSS modified',
    reset: 'Reset',
  },
  zh: {
    modified: 'CSS 已修改',
    reset: '复原',
  },
  ja: {
    modified: 'CSS を変更済み',
    reset: 'リセット',
  },
};

export function CssModificationIndicator() {
  const lang = useLang();
  const text = TEXT[lang as keyof typeof TEXT] ?? TEXT.en;
  const { hasModifications, resetAll } = useCssModification();

  if (!hasModifications) {
    return null;
  }

  return (
    <FloatingToolbar label={text.modified} kind="css">
      <button type="button" onClick={resetAll} className={styles.action}>
        {text.reset}
      </button>
    </FloatingToolbar>
  );
}

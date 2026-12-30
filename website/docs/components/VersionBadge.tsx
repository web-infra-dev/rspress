import { useLang } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import styles from './VersionBadge.module.scss';

export interface VersionBadgeProps {
  version: string;
}

const ADDED_IN = { en: 'Added in', zh: '新增于', ja: '追加：' };

export function VersionBadge({ version }: VersionBadgeProps) {
  const lang = useLang();
  const normalizedVersion = version.trim().replace(/^v/i, '');

  return (
    <div className={`${styles.wrapper} rp-not-doc`}>
      <span className={styles.badge}>
        <Link
          href={`https://github.com/web-infra-dev/rspress/releases/tag/v${normalizedVersion}`}
        >
          {ADDED_IN[lang as keyof typeof ADDED_IN] ?? ADDED_IN.en} v
          {normalizedVersion}
        </Link>
      </span>
    </div>
  );
}

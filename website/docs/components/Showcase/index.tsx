import { useHead, useLang } from '@rspress/core/runtime';
import styles from './index.module.scss';
import { showcaseSites } from './sites';
import { useMasonry } from './useMasonry';

const TEXT = {
  en: {
    intro: 'Discover websites built with Rspress.',
    using: 'Using Rspress? ',
    share: 'Share your site',
    end: '.',
    screenshot: 'screenshot',
  },
  zh: {
    intro: '探索使用 Rspress 构建的网站。',
    using: '也在使用 Rspress？',
    share: '分享你的网站',
    end: '。',
    screenshot: '网站截图',
  },
  ja: {
    intro: 'Rspress で構築された Web サイトを紹介します。',
    using: 'Rspress をお使いですか？',
    share: 'サイトを共有してください',
    end: '。',
    screenshot: 'のスクリーンショット',
  },
};

export function Showcase() {
  const lang = useLang();
  const text = TEXT[lang as keyof typeof TEXT] ?? TEXT.en;
  const galleryRef = useMasonry();

  useHead({
    title: 'Showcase - Rspress',
    meta: [{ property: 'og:title', content: 'Showcase - Rspress' }],
  });

  return (
    <main className={styles.showcase}>
      <header className={styles.header}>
        <div>
          <h1>Showcase</h1>
          <p>{text.intro}</p>
        </div>
        <p className={styles.contribute}>
          {text.using}
          <a
            href="https://github.com/web-infra-dev/rspress/discussions/607"
            target="_blank"
            rel="noopener noreferrer"
          >
            {text.share}
          </a>
          {text.end}
        </p>
      </header>
      <ul ref={galleryRef} className={styles.gallery}>
        {showcaseSites.map(site => (
          <li key={site.url} className={styles.card}>
            <a href={site.url} target="_blank" rel="noopener noreferrer">
              <h2>
                {site.title}
                <span aria-hidden="true">↗</span>
              </h2>
              <img
                src={site.image}
                alt={`${site.title} ${text.screenshot}`}
                width={site.width}
                height={site.height}
                loading="lazy"
                decoding="async"
              />
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

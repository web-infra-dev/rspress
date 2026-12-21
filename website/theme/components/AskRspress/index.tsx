import { useLang } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme-original';
import { useEffect, useRef, useState } from 'react';
import type { createSearch, Locale } from './search';
import styles from './index.module.scss';

type Search = ReturnType<typeof createSearch>;

const copy = {
  en: {
    title: 'Ask Rspress',
    close: 'Close',
    placeholder: 'Ask a question about Rspress…',
    submit: 'Find documentation',
    examples: 'Try a question',
    suggestions: [
      'How do I organize my sidebar?',
      'How can I add another language?',
      'Why does my build fail with “window is not defined”?',
    ],
    results: 'Suggested reading',
    empty: 'No close match. Try a different question or use the site search.',
    loading: 'Loading the English model…',
    error: 'Could not load the model.',
    retry: 'Retry',
    privacy: 'Questions stay in this browser',
  },
  zh: {
    title: '问问 Rspress',
    close: '关闭',
    placeholder: '输入关于 Rspress 的问题…',
    submit: '查找文档',
    examples: '试试这些问题',
    suggestions: [
      '怎么让网站支持中英文切换？',
      '如何调整侧边栏的顺序？',
      '构建时报 window is not defined 怎么办？',
    ],
    results: '推荐阅读',
    empty: '没有找到相关文档。请换个问法，或使用站内搜索。',
    loading: '正在加载中文模型…',
    error: '模型加载失败。',
    retry: '重试',
    privacy: '问题仅在当前浏览器中处理',
  },
};

const models = new Map<Locale, Promise<Search>>();

function loadModel(lang: Locale) {
  const cached = models.get(lang);
  if (cached) return cached;
  const request = Promise.all([
    import('./search'),
    fetch(`/ask-rspress/${lang}.bin`).then(response => {
      if (!response.ok) throw new Error(response.statusText);
      return response.arrayBuffer();
    }),
  ]).then(([{ createSearch }, bytes]) => createSearch(bytes, lang));
  models.set(lang, request);
  request.catch(() => models.delete(lang));
  return request;
}

function Spark() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M10 4c1.5 6 2.5 7 8 8.5C12.5 14 11.5 15 10 21c-1.5-6-2.5-7-8-8.5C7.5 11 8.5 10 10 4Z M19 2v6m-3-3h6" />
    </svg>
  );
}

export function AskRspress() {
  const lang = useLang() === 'zh' ? 'zh' : 'en';
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label={copy[lang].title}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Spark />
        <span>{copy[lang].title}</span>
      </button>
      {open && (
        <AskDialog key={lang} lang={lang} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function AskDialog({ lang, onClose }: { lang: Locale; onClose: () => void }) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [search, setSearch] = useState<Search>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    field.current?.focus();
    return () => el.close();
  }, []);

  useEffect(() => {
    let active = true;
    loadModel(lang).then(
      model => {
        if (active) setSearch(() => model);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [lang, attempt]);

  const results = submitted && search ? search(submitted) : [];
  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      aria-label={t.title}
      className={styles.dialog}
      onClose={event => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section>
        <header>
          <Spark />
          <strong>{t.title}</strong>
          <button type="button" aria-label={t.close} onClick={close}>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 18 18"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="m4 4 10 10M14 4 4 14" />
            </svg>
          </button>
        </header>
        <form
          onSubmit={event => {
            event.preventDefault();
            setSubmitted(query.trim());
          }}
        >
          <input
            ref={field}
            value={query}
            aria-label={t.placeholder}
            placeholder={t.placeholder}
            maxLength={512}
            autoComplete="off"
            onChange={event => {
              setQuery(event.target.value);
              setSubmitted('');
            }}
          />
          <button type="submit" aria-label={t.submit} disabled={!query.trim()}>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 17V3m-6 6 6-6 6 6" />
            </svg>
          </button>
        </form>
        <div className={styles.content} aria-live="polite">
          {failed ? (
            <p>
              {t.error}{' '}
              <button
                type="button"
                className={styles.retry}
                onClick={() => {
                  setFailed(false);
                  setAttempt(n => n + 1);
                }}
              >
                {t.retry}
              </button>
            </p>
          ) : !submitted ? (
            <>
              <p>{t.examples}</p>
              {t.suggestions.map(question => (
                <button
                  className={styles.suggestion}
                  type="button"
                  key={question}
                  onClick={() => {
                    setQuery(question);
                    setSubmitted(question);
                    field.current?.focus();
                  }}
                >
                  <span>{question}</span>
                  <span aria-hidden="true">↗</span>
                </button>
              ))}
            </>
          ) : !search ? (
            <p>{t.loading}</p>
          ) : !results.length ? (
            <p>{t.empty}</p>
          ) : (
            <>
              <p>{t.results}</p>
              {results.map(hit => (
                <Link
                  key={hit.href}
                  className={styles.result}
                  href={hit.href}
                  onClick={close}
                >
                  <strong>
                    {hit.title}
                    <span aria-hidden="true"> →</span>
                  </strong>
                  <span>{hit.description}</span>
                </Link>
              ))}
            </>
          )}
        </div>
        <footer>
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          >
            <rect x="3" y="7" width="10" height="8" rx="2" />
            <path d="M5 7V4a3 3 0 0 1 6 0v3" />
          </svg>
          {t.privacy}
        </footer>
      </section>
    </dialog>
  );
}

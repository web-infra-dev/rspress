import {
  CodeButtonGroup,
  type CodeButtonGroupProps,
  codeBlockIcons,
  IconArrowDown,
  IconCodeFile,
  SvgWrapper,
  type SvgWrapperProps,
  useCodeButtonGroup,
} from '@rspress/core/theme';
import clsx from 'clsx';
import {
  isValidElement,
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import './index.scss';

const DEFAULT_FOLD_HEIGHT = 300;

export type CodeBlockTitleIconItem = SvgWrapperProps['icon'] | ReactElement;

export type CodeBlockTitleIcon =
  | CodeBlockTitleIconItem
  | {
      light: CodeBlockTitleIconItem;
      dark: CodeBlockTitleIconItem;
    };

function isThemedTitleIcon(
  icon: CodeBlockTitleIcon,
): icon is { light: CodeBlockTitleIconItem; dark: CodeBlockTitleIconItem } {
  return (
    typeof icon === 'object' &&
    icon !== null &&
    !isValidElement(icon) &&
    'light' in icon &&
    'dark' in icon
  );
}

function renderTitleIconItem(icon: CodeBlockTitleIconItem, className: string) {
  return (
    <span className={className} aria-hidden="true">
      {isValidElement(icon) ? icon : <SvgWrapper icon={icon} />}
    </span>
  );
}

const normalizedCodeBlockIconsCache = new WeakMap<
  Record<string, CodeBlockTitleIcon>,
  Map<string, CodeBlockTitleIcon> | null
>();

function getNormalizedCodeBlockIcons(
  customIcons: Record<string, CodeBlockTitleIcon> | undefined,
): Map<string, CodeBlockTitleIcon> | null {
  if (!customIcons) {
    return null;
  }
  const cached = normalizedCodeBlockIconsCache.get(customIcons);
  if (cached !== undefined) {
    return cached;
  }
  let normalizedMap: Map<string, CodeBlockTitleIcon> | null = null;
  for (const key in customIcons) {
    if (Object.hasOwn(customIcons, key)) {
      if (!normalizedMap) {
        normalizedMap = new Map<string, CodeBlockTitleIcon>();
      }
      normalizedMap.set(key.toLowerCase(), customIcons[key]);
    }
  }
  normalizedCodeBlockIconsCache.set(customIcons, normalizedMap);
  return normalizedMap;
}

function resolveCustomCodeBlockIcon(
  filename: string,
  customIcons: Record<string, CodeBlockTitleIcon> | undefined,
): CodeBlockTitleIcon | undefined {
  const normalizedMap = getNormalizedCodeBlockIcons(customIcons);
  if (!normalizedMap) {
    return undefined;
  }

  const normalizedPath = filename.trim().toLowerCase();
  const fullPathMatch = normalizedMap.get(normalizedPath);
  if (fullPathMatch) {
    return fullPathMatch;
  }

  const basename = normalizedPath.split(/[\\/]/).pop() ?? '';
  const basenameMatch = normalizedMap.get(basename);
  if (basenameMatch) {
    return basenameMatch;
  }

  for (
    let dot = basename.indexOf('.');
    dot !== -1;
    dot = basename.indexOf('.', dot + 1)
  ) {
    const extWithDot = basename.slice(dot);
    const dotMatch = normalizedMap.get(extWithDot);
    if (dotMatch) {
      return dotMatch;
    }
    const ext = basename.slice(dot + 1);
    const extMatch = normalizedMap.get(ext);
    if (extMatch) {
      return extMatch;
    }
  }

  return undefined;
}

export type CodeBlockProps = {
  title?: string;
  filename?: string;
  titleIcon?: CodeBlockTitleIcon;
  lang?: string;
  /**
   * @default false
   */
  wrapCode?: boolean;
  /**
   * @default false
   */
  lineNumbers?: boolean;
  /**
   * @default false
   */
  fold?: boolean;
  height?: number;
  containerElementClassName?: string;
  codeButtonGroupProps?: Omit<
    CodeButtonGroupProps,
    'copyElementRef' | 'wrapCode' | 'toggleWrapCode'
  >;
  children?: React.ReactNode;
};
/**
 * This component only provides styling and must be used with Shiki.
 * If you need runtime code highlighting, please use <CodeBlockRuntime /> instead.
 *
 * @example
 *
 * Input:
 *
 * ```tsx
 * <CodeBlock lang="js" title="test.js">
 *    <pre class="shiki css-variables">
 *      <code></code>
 *    </pre>
 * </CodeBlock>
 * ```
 *
 * Expected html output:
 *
 * ```html
 * <div class="rp-codeblock language-js">
 *  <div class="rp-codeblock__title">test.js</div>
 *  <div class="rp-codeblock__content">
 *    <div>
 *      <pre class="shiki css-variables">
 *        <code>
 *        </code>
 *      </pre>
 *    </div>
 *    <div class="rp-code-button-group">
 *      <button class="rp-code-button-group__button rp-code-wrap-button" title="Toggle code wrap"></button>
 *      <button class="rp-code-button-group__button rp-code-copy-button" title="Copy code"></button>
 *    </div>
 *  </div>
 *</div>
 *```
 */
export function CodeBlock({
  containerElementClassName,
  title,
  filename,
  titleIcon,
  lang = 'txt',
  wrapCode: wrapCodeProp = false,
  lineNumbers: lineNumbersProp = false,
  fold = false,
  height,
  codeButtonGroupProps,
  children,
}: CodeBlockProps) {
  if (import.meta.env.SSG_MD) {
    return <>{children}</>;
  }

  const displayTitle = filename || title;
  const resolvedTitleIcon = filename
    ? (resolveCustomCodeBlockIcon(filename, codeBlockIcons) ??
      titleIcon ??
      IconCodeFile)
    : titleIcon;

  const {
    wrapCode: wrapCodeState,
    toggleWrapCode,
    copyElementRef,
  } = useCodeButtonGroup(wrapCodeProp);
  const [expanded, setExpanded] = useState(false);
  const [needFold, setNeedFold] = useState(false);
  const hasScroll = !fold && height !== undefined;
  const codeBlockRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fold || !contentRef.current) {
      setNeedFold(false);
      return;
    }
    const foldHeight = height ?? DEFAULT_FOLD_HEIGHT;
    const realHeight = contentRef.current.scrollHeight;
    setNeedFold(realHeight > foldHeight);
  }, [fold, height]);

  const handleFoldToggle = useCallback(() => {
    if (expanded) {
      setExpanded(false);
      requestAnimationFrame(() => {
        if (codeBlockRef.current) {
          const rect = codeBlockRef.current.getBoundingClientRect();
          if (rect.top < 0) {
            window.scrollBy({
              top: rect.top - 16,
              behavior: 'smooth',
            });
          }
        }
      });
    } else {
      setExpanded(true);
    }
  }, [expanded]);

  return (
    <div
      className={clsx(
        'rp-codeblock',
        `language-${lang}`,
        containerElementClassName,
      )}
      ref={codeBlockRef}
    >
      {displayTitle && (
        <div className="rp-codeblock__title">
          {resolvedTitleIcon &&
            (isThemedTitleIcon(resolvedTitleIcon) ? (
              <>
                {renderTitleIconItem(
                  resolvedTitleIcon.light,
                  'rp-codeblock__title-icon rp-codeblock__title-icon--light',
                )}
                {renderTitleIconItem(
                  resolvedTitleIcon.dark,
                  'rp-codeblock__title-icon rp-codeblock__title-icon--dark',
                )}
              </>
            ) : (
              renderTitleIconItem(resolvedTitleIcon, 'rp-codeblock__title-icon')
            ))}
          <span className="rp-codeblock__title-text">{displayTitle}</span>
        </div>
      )}
      <div
        className={clsx(
          'rp-codeblock__content',
          wrapCodeState && 'rp-codeblock__content--wrap-code',
          lineNumbersProp && 'rp-codeblock__content--line-numbers',
          needFold && !expanded && 'rp-codeblock__content--fold',
          hasScroll && 'rp-codeblock__content--scroll',
        )}
        style={
          needFold && !expanded
            ? { maxHeight: `${height ?? DEFAULT_FOLD_HEIGHT}px` }
            : hasScroll
              ? { maxHeight: `${height}px` }
              : undefined
        }
        ref={contentRef}
      >
        <div
          className="rp-codeblock__content__scroll-container rp-scrollbar rp-scrollbar--always"
          ref={copyElementRef}
        >
          {children}
        </div>
        <CodeButtonGroup
          {...codeButtonGroupProps}
          copyElementRef={copyElementRef}
          wrapCode={wrapCodeState}
          toggleWrapCode={toggleWrapCode}
        />
      </div>
      {needFold && (
        <button
          type="button"
          className={clsx(
            'rp-codeblock__fold-btn',
            expanded && 'rp-codeblock__fold-btn--expanded',
          )}
          onClick={handleFoldToggle}
          aria-label={expanded ? 'Collapse code' : 'Expand code'}
          aria-expanded={expanded}
        >
          <SvgWrapper
            icon={IconArrowDown}
            className="rp-codeblock__fold-btn__icon"
          />
        </button>
      )}
    </div>
  );
}

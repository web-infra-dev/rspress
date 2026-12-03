import { useFrontmatter, useSite } from '@rspress/core/runtime';
import {
  LlmsContainer,
  LlmsCopyButton,
  LlmsViewOptions,
  Tag,
} from '@rspress/core/theme';
import clsx from 'clsx';
import type React from 'react';
import './index.scss';

export interface DocHeaderProps extends React.ComponentProps<'h1'> {
  /**
   * Optional content rendered before the heading row (e.g. status badges or breadcrumbs).
   */
  beforeTitle?: React.ReactNode;
  /**
   * Optional content rendered after the header content.
   */
  afterTitle?: React.ReactNode;
  /**
   * Custom tag element rendered alongside the title.
   * Defaults to `<Tag tag={frontmatter.tag} />`.
   * Pass `null` or `false` to hide the default tag.
   */
  tag?: React.ReactNode;
  /**
   * Custom actions area (e.g. LLMs copy and view options buttons).
   * Defaults to the built-in LLMs UI when enabled with `placement: 'title'`.
   * Pass `null` or `false` to hide the default actions.
   */
  actions?: React.ReactNode;
}

export function DocHeader(props: DocHeaderProps) {
  const {
    className,
    children,
    beforeTitle,
    afterTitle,
    tag: customTag,
    actions: customActions,
    ...rest
  } = props;

  if (import.meta.env.SSG_MD) {
    return <h1 {...rest}>{children}</h1>;
  }

  const {
    frontmatter: { tag: frontmatterTag },
  } = useFrontmatter();

  const { site } = useSite();
  const llmsUI = site?.themeConfig?.llmsUI;
  const placement =
    typeof llmsUI === 'object' ? (llmsUI?.placement ?? 'title') : 'title';

  const resolvedTag =
    customTag !== undefined ? (
      customTag
    ) : frontmatterTag ? (
      <Tag tag={frontmatterTag} />
    ) : null;

  const resolvedActions =
    customActions !== undefined ? (
      customActions
    ) : import.meta.env.ENABLE_LLMS_UI && placement === 'title' ? (
      <LlmsContainer>
        <LlmsCopyButton />
        <LlmsViewOptions />
      </LlmsContainer>
    ) : null;

  return (
    <header className="rp-doc-header">
      {beforeTitle}
      <div className="rp-doc-header__title-row">
        <h1
          className={clsx('rp-toc-include', 'rp-doc-header__title', className)}
          {...rest}
        >
          {children}
        </h1>
        {resolvedTag && (
          <div className="rp-doc-header__tags rp-not-doc">{resolvedTag}</div>
        )}
      </div>
      {resolvedActions && (
        <div className="rp-doc-header__actions">{resolvedActions}</div>
      )}
      {afterTitle}
    </header>
  );
}

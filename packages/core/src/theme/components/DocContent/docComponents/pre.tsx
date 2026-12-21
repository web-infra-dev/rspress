import { CodeBlock, type CodeBlockProps } from '@rspress/core/theme';

export type ShikiPreProps = CodeBlockProps &
  React.HTMLAttributes<HTMLPreElement>;

export function ShikiPre({
  title,
  filename,
  titleIcon,
  lang,
  wrapCode,
  lineNumbers,
  fold,
  height,
  containerElementClassName,
  codeButtonGroupProps,
  ...otherProps
}: ShikiPreProps) {
  return (
    <CodeBlock
      title={title}
      filename={filename}
      titleIcon={titleIcon}
      lang={lang}
      wrapCode={wrapCode}
      lineNumbers={lineNumbers}
      fold={fold}
      height={height}
      containerElementClassName={containerElementClassName}
      codeButtonGroupProps={codeButtonGroupProps}
    >
      {/* data-lang is a meta for SSG-MD */}
      <pre {...otherProps} data-lang={lang} data-title={filename || title} />
    </CodeBlock>
  );
}

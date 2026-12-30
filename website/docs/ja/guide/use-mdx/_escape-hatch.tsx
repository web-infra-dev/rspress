import { getCustomMDXComponent } from '@rspress/core/theme';

export default () => {
  const { p: P, code: Code } = getCustomMDXComponent();
  return (
    <P className="rp-doc">
      これは tsx の内容ですが、<Code>@rspress/core</Code>{' '}
      のようにドキュメントと同じスタイルになります。ただし、className="rp-not-doc"
      を指定した <Code className="rp-not-doc">@rspress/core</Code>{' '}
      には適用されません
    </P>
  );
};

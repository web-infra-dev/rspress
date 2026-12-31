import {
  FallbackHeading as DefaultHeading,
  Overview,
} from '@rspress/core/theme-original';
import { type ComponentProps, createContext, useContext } from 'react';

const PreviewTitle = createContext<string | undefined>(undefined);

export function OverviewPreview({
  title,
  ...props
}: ComponentProps<typeof Overview> & { title: string }) {
  return (
    <PreviewTitle.Provider value={title}>
      <Overview {...props} />
    </PreviewTitle.Provider>
  );
}

// Embedded overviews share the guide's page data, including its H1.
export function FallbackHeading(props: ComponentProps<typeof DefaultHeading>) {
  const title = useContext(PreviewTitle);
  if (title && props.level === 1) {
    return (
      <p>
        <strong>{title}</strong>
      </p>
    );
  }
  return <DefaultHeading {...props} />;
}

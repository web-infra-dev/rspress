import { isValidElement, type ReactNode } from 'react';
import './index.scss';

export interface CalloutProps {
  type:
    | 'tip'
    | 'note'
    | 'important'
    | 'warning'
    | 'caution'
    | 'danger'
    | 'info'
    | 'details';
  title?: string;
  children: ReactNode;
}

function capitalize(type: string) {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

/**
 * Construct the DOM structure of the container directive.
 * For example:
 *
 * ::: tip {title="foo"}
 * This is a tip
 * :::
 *
 * will be transformed to:
 *
 * <div class="rp-callout rp-callout--tip">
 *   <div class="rp-callout__title">Tip</div>
 *   <div class="rp-callout__content">
 *     <p>This is a tip</p>
 *   </div>
 * </div>
 */
export function Callout({ type, title, children }: CalloutProps): ReactNode {
  let heading: ReactNode = title ?? capitalize(type);
  const first = Array.isArray(children) ? children[0] : children;
  if (
    title === undefined &&
    isValidElement<{ 'data-callout-title'?: string; children: ReactNode }>(
      first,
    ) &&
    first.props['data-callout-title'] !== undefined
  ) {
    heading = first.props.children;
    children = Array.isArray(children) ? children.slice(1) : null;
  }

  if (import.meta.env.SSG_MD) {
    return (
      <blockquote>
        <p>
          <strong>{heading}</strong>
        </p>
        {children}
      </blockquote>
    );
  }

  const isDetails = type === 'details';

  if (isDetails) {
    return (
      <details className={`rp-callout rp-callout--${type}`}>
        <summary className="rp-callout__title">{heading}</summary>
        <div className="rp-callout__content">{children}</div>
      </details>
    );
  }

  return (
    <div className={`rp-callout rp-callout--${type}`}>
      <div className="rp-callout__title">{heading}</div>
      <div className="rp-callout__content">{children}</div>
    </div>
  );
}

export default Callout;

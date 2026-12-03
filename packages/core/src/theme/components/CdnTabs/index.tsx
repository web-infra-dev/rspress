import {
  getCustomMDXComponent,
  IconJsdelivr,
  IconUnpkg,
  SvgWrapper,
  Tab,
  Tabs,
} from '@rspress/core/theme';
import { Fragment, type ReactNode, useMemo } from 'react';

export type CdnName = 'jsdelivr' | 'unpkg';

export type CdnProvider = {
  /** Unique tab identifier within the CDN list. */
  name: string;
  /** Tab label. Defaults to the provider name. */
  label?: string;
  /** Builds a URL from the encoded package specifier and file path. */
  getUrl: (packageName: string, file: string) => string;
  /** Icon shown next to the tab label. */
  icon?: ReactNode;
};

export type CdnTabsProps = {
  /** Package name and version, e.g. `bootstrap@5`. */
  package: string;
  /** CSS and JavaScript asset paths within the package. */
  files: ReadonlyArray<string>;
  /** Built-in CDNs to display, in tab order. Defaults to jsDelivr and unpkg. */
  cdns?: ReadonlyArray<CdnName>;
  /** Custom providers appended after the built-in tabs. */
  additionalTabs?: ReadonlyArray<CdnProvider>;
};

const DEFAULT_CDNS: ReadonlyArray<CdnName> = ['jsdelivr', 'unpkg'];

const CDN_INFO: Record<CdnName, Pick<CdnProvider, 'label' | 'getUrl'>> = {
  jsdelivr: {
    label: 'jsDelivr',
    getUrl: (packageName, file) =>
      `https://cdn.jsdelivr.net/npm/${packageName}/${file}`,
  },
  unpkg: {
    label: 'unpkg',
    getUrl: (packageName, file) => `https://unpkg.com/${packageName}/${file}`,
  },
};

function encodePath(path: string): string {
  return path
    .split('/')
    .map(segment => encodeURIComponent(segment).replace(/%40/gi, '@'))
    .join('/');
}

type AssetTag = {
  tag: 'link' | 'script';
  attributes: Record<string, string>;
};

function getAssetTags(
  packageName: string,
  files: ReadonlyArray<string>,
  getUrl: CdnProvider['getUrl'],
): AssetTag[] {
  const encodedPackageName = encodePath(packageName);
  return files.flatMap<AssetTag>(file => {
    const lowerCaseFile = file.toLowerCase();
    const isCss = lowerCaseFile.endsWith('.css');
    if (!isCss && !lowerCaseFile.endsWith('.js')) {
      return [];
    }
    const url = getUrl(encodedPackageName, encodePath(file))
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    return isCss
      ? [{ tag: 'link', attributes: { rel: 'stylesheet', href: url } }]
      : [{ tag: 'script', attributes: { src: url } }];
  });
}

function getHtmlSnippet(tags: AssetTag[]): string {
  return tags
    .map(({ tag, attributes }) => {
      const attrs = Object.entries(attributes)
        .map(([name, value]) => `${name}="${value}"`)
        .join(' ');
      return tag === 'link'
        ? `<${tag} ${attrs} />`
        : `<${tag} ${attrs}></${tag}>`;
    })
    .join('\n');
}

export function CdnTabs({
  package: packageName,
  files,
  cdns = DEFAULT_CDNS,
  additionalTabs = [],
}: CdnTabsProps) {
  const Pre = useMemo(
    () => getCustomMDXComponent().pre,
    [getCustomMDXComponent],
  );
  const providers = [
    ...cdns.map((name): CdnProvider => ({
      name,
      ...CDN_INFO[name],
      icon: (
        <SvgWrapper
          icon={name === 'jsdelivr' ? IconJsdelivr : IconUnpkg}
          width="1em"
          height="1em"
          aria-hidden="true"
        />
      ),
    })),
    ...additionalTabs,
  ];
  const tabs = providers.map(({ name, label = name, icon, getUrl }) => ({
    name,
    label,
    icon,
    tags: getAssetTags(packageName, files, getUrl),
  }));

  if (import.meta.env.SSG_MD) {
    return tabs
      .map(
        ({ label, tags }) =>
          `\n\`\`\`html [${label}]\n${getHtmlSnippet(tags)}\n\`\`\`\n`,
      )
      .join('');
  }

  const groupId = additionalTabs.length
    ? `cdn:${JSON.stringify(tabs.map(({ name }) => name))}`
    : 'cdn';

  return (
    <Tabs groupId={groupId}>
      {tabs.map(({ name, label, icon, tags }) => (
        <Tab
          key={name}
          value={name}
          label={
            icon ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {icon}
                {label}
              </span>
            ) : (
              label
            )
          }
        >
          <Pre
            lang="html"
            className="shiki css-variables"
            style={{
              backgroundColor: 'var(--shiki-background)',
              color: 'var(--shiki-foreground)',
            }}
          >
            <code style={{ whiteSpace: 'pre' }}>
              {/* These generated tags have a fixed grammar, so highlight them directly. */}
              {tags.map(({ tag, attributes }, index) => (
                <Fragment key={index}>
                  {index > 0 ? '\n' : null}
                  <span className="line">
                    {'<'}
                    <span style={{ color: 'var(--shiki-token-keyword)' }}>
                      {tag}
                    </span>
                    {Object.entries(attributes).map(([name, value]) => (
                      <Fragment key={name}>
                        {' '}
                        <span style={{ color: 'var(--shiki-token-function)' }}>
                          {name}
                        </span>
                        {'='}
                        <span
                          style={{
                            color: 'var(--shiki-token-string-expression)',
                          }}
                        >{`"${value}"`}</span>
                      </Fragment>
                    ))}
                    {tag === 'link' ? (
                      ' />'
                    ) : (
                      <>
                        {'></'}
                        <span style={{ color: 'var(--shiki-token-keyword)' }}>
                          {tag}
                        </span>
                        {'>'}
                      </>
                    )}
                  </span>
                </Fragment>
              ))}
            </code>
          </Pre>
        </Tab>
      ))}
    </Tabs>
  );
}

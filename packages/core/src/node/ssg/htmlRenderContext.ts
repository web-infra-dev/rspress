import type { UserConfig } from '@rspress/shared';

export type HtmlRenderContext = Pick<UserConfig, 'base' | 'siteOrigin'> & {
  defaultLang: string;
  defaultVersion: string;
  ssg: NonNullable<UserConfig['ssg']>;
  enableSsgMd: boolean;
};

import { RSPRESS_VERSION } from '../../constants';

export function renderGeneratorMeta(): string {
  return `<meta name="generator" content="Rspress v${RSPRESS_VERSION}">`;
}

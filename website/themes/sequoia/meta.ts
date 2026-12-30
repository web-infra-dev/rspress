export default {
  id: 'sequoia',
  name: 'Sequoia',
  description: {
    en: 'Mintlify-inspired grid, square corners, and a numbered outline.',
    zh: '参考 Mintlify，采用方角、细分隔线与编号目录。',
    ja: 'Mintlify に着想を得た、グリッド、直角の角、番号付きの目次。',
  },
  palette: ['#136e3c', '#e3efe7', '#f1f2f1', '#202020'],
  preview: {
    light: {
      accent: '#136e3c',
      tint: '#e3efe7',
      background: '#f8f9f8',
      soft: '#f1f2f1',
      border: '#dfe3df',
      line: '#dfe3df',
      text: '#202020',
    },
    dark: {
      accent: '#77d499',
      tint: '#203b2a',
      background: '#171a18',
      soft: '#1e211f',
      border: '#333934',
      line: '#333934',
      text: '#eee',
    },
  },
  source: {
    repository: 'https://github.com/web-infra-dev/rspress',
    ref: 'main',
    directory: 'website/themes/sequoia',
  },
} as const;

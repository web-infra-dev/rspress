export default {
  id: 'mint',
  name: 'Mint',
  description: {
    en: 'Mintlify-inspired sidebar sections, rounded links, and a slim outline.',
    zh: '参考 Mintlify，采用侧栏分区、圆角高亮与细线目录。',
    ja: 'Mintlify に着想を得た、サイドバーのセクション、角丸のリンク、細い目次。',
  },
  palette: ['#128345', '#e4f4ea', '#f8faf8', '#1c201e'],
  preview: {
    showDividers: false,
    light: {
      accent: '#128345',
      tint: '#e4f4ea',
      background: '#f8faf8',
      soft: '#eef1ef',
      border: '#dadfdb',
      line: '#cdd5cf',
      text: '#1c201e',
    },
    dark: {
      accent: '#52d68d',
      tint: '#163525',
      background: '#171a19',
      soft: '#222624',
      border: '#343935',
      line: '#484f4b',
      text: '#f0f3f1',
    },
  },
  source: {
    repository: 'https://github.com/web-infra-dev/rspress',
    ref: 'main',
    directory: 'website/themes/mint',
  },
} as const;

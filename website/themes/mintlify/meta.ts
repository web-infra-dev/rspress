export default {
  id: 'mintlify',
  name: 'mintlify',
  description: {
    en: 'Section tabs, a cool gray sidebar, and cobalt accents for API docs.',
    zh: '双层导航、浅灰侧栏与钴蓝色高亮，适合 API 文档。',
  },
  palette: ['#3964fe', '#e4edfd', '#f9fafb', '#0f1115'],
  preview: {
    light: {
      accent: '#3964fe',
      tint: '#e4edfd',
      background: '#fff',
      soft: '#f9fafb',
      border: '#e1e5ee',
      line: '#e1e5ee',
      text: '#0f1115',
    },
    dark: {
      accent: '#679efe',
      tint: '#283040',
      background: '#151517',
      soft: '#1b1b1c',
      border: '#353638',
      line: '#353638',
      text: '#e9ecf2',
    },
  },
  source: {
    repository: 'https://github.com/web-infra-dev/rspress',
    ref: 'main',
    directory: 'website/themes/mintlify',
  },
} as const;

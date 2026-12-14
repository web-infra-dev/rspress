export default {
  id: 'folio',
  name: 'Folio',
  description: {
    en: 'Section tabs, a cool gray sidebar, and cobalt accents for API docs.',
    zh: '双层导航、浅灰侧栏与钴蓝色高亮，适合 API 文档。',
  },
  palette: ['#345de0', '#e5edff', '#f7f8fb', '#202530'],
  preview: {
    light: {
      accent: '#345de0',
      tint: '#e5edff',
      background: '#fff',
      soft: '#f7f8fb',
      border: '#dfe4ed',
      line: '#cbd2df',
      text: '#202530',
    },
    dark: {
      accent: '#94afff',
      tint: '#202f52',
      background: '#101319',
      soft: '#151920',
      border: '#2c3441',
      line: '#3b4556',
      text: '#e1e6ef',
    },
  },
  source: {
    repository: 'https://github.com/web-infra-dev/rspress',
    ref: 'main',
    directory: 'website/themes/folio',
  },
} as const;

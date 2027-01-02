import type { ZH_LOCALES } from '@rspress/plugin-algolia/runtime';

export const JA_LOCALES: typeof ZH_LOCALES = {
  ja: {
    placeholder: 'ドキュメントを検索',
    translations: {
      button: {
        buttonText: '検索',
        buttonAriaLabel: '検索',
      },
      modal: {
        searchBox: {
          clearButtonTitle: '検索キーワードをクリア',
          clearButtonAriaLabel: '検索キーワードをクリア',
          closeButtonText: 'キャンセル',
          closeButtonAriaLabel: 'キャンセル',
        },
        startScreen: {
          recentSearchesTitle: '検索履歴',
          noRecentSearchesText: '検索履歴はありません',
          saveRecentSearchButtonTitle: '検索履歴に保存',
          removeRecentSearchButtonTitle: '検索履歴から削除',
          favoriteSearchesTitle: 'お気に入り',
          removeFavoriteSearchButtonTitle: 'お気に入りから削除',
        },
        errorScreen: {
          titleText: '検索結果を取得できませんでした',
          helpText: 'ネットワーク接続を確認してください',
        },
        footer: {
          selectText: '選択',
          navigateText: '移動',
          closeText: '閉じる',
          poweredByText: '検索提供',
        },
        noResultsScreen: {
          noResultsText: '検索結果が見つかりませんでした',
          suggestedQueryText: '次のキーワードをお試しください',
          reportMissingResultsText: '結果が表示されるべきだと思いますか？',
          reportMissingResultsLinkText: 'フィードバックを送る',
        },
      },
    },
  },
};

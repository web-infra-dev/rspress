import { type Locales, ZH_LOCALES } from '@rspress/plugin-algolia/runtime';

export const searchLocales: Locales = {
  ...ZH_LOCALES,
  ar: {
    placeholder: 'ابحث في التوثيق',
    translations: {
      button: { buttonText: 'بحث', buttonAriaLabel: 'بحث' },
      modal: {
        searchBox: {
          clearButtonTitle: 'مسح البحث',
          clearButtonAriaLabel: 'مسح البحث',
          closeButtonText: 'إلغاء',
          closeButtonAriaLabel: 'إلغاء',
        },
        startScreen: {
          recentSearchesTitle: 'عمليات البحث الأخيرة',
          noRecentSearchesText: 'لا توجد عمليات بحث حديثة',
          saveRecentSearchButtonTitle: 'حفظ في المفضلة',
          removeRecentSearchButtonTitle: 'إزالة من السجل',
          favoriteSearchesTitle: 'المفضلة',
          removeFavoriteSearchButtonTitle: 'إزالة من المفضلة',
        },
        errorScreen: {
          titleText: 'تعذّر جلب النتائج',
          helpText: 'تحقق من اتصالك بالإنترنت',
        },
        footer: {
          selectText: 'اختيار',
          navigateText: 'تنقّل',
          closeText: 'إغلاق',
          poweredByText: 'البحث بواسطة',
        },
        noResultsScreen: {
          noResultsText: 'لا توجد نتائج مطابقة',
          suggestedQueryText: 'جرّب البحث عن',
          reportMissingResultsText: 'هل تتوقع العثور على نتائج؟',
          reportMissingResultsLinkText: 'أخبرنا',
        },
      },
    },
  },
};

# Ask Rspress

The website trains no models at build time. Opening the dialog loads a small classifier for the current locale. It ranks local documentation links and can return an empty list. Algolia stays independent.

This revision uses the [English and Chinese models and runtime from 3c640e5](https://github.com/SoonIter/rspress-llms-model/tree/3c640e550854bf39485cef70a21bf1163dc5b663).

## Refresh the models

1. Check out [the training repository](https://github.com/SoonIter/rspress-llms-model) and follow its verification instructions.
2. Copy both `artifacts/*.bin` files into `website/docs/public/ask-rspress/` and `src/search.ts` into this folder from the same revision. The weights depend on the tokenizer and binary layout.
3. Build the site and run `npm run verify:site -- /path/to/rspress/website` from the training repository to check the files and routes. Try both languages, a technical identifier such as `_meta.json`, and an unrelated question. In the network panel, check that only one model loads when the dialog opens and that submitting questions makes no model requests.

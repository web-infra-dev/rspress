# Ask Rspress

DocSearch sends queries to Algolia as usual. The website also ranks pages in the browser and adds up to three recommendations above the keyword results. The first recommendation includes the page summary. Matching page URLs appear once. Links to specific sections stay in the results.

Opening DocSearch loads the ranking code and one model for the current language. If the model fails to load, has no close match, or is still loading 100 ms after Algolia responds, DocSearch shows the original results. A slow download can be reused by the next query. The website requires no training step or AI service.

This revision uses the [English and Chinese models and runtime from dd477b8](https://github.com/SoonIter/rspress-llms-model/tree/dd477b82ed028f54cb94bb5ed062ab0184591f9d).

## Refresh the models

1. Check out [the training repository](https://github.com/SoonIter/rspress-llms-model) and follow its verification instructions.
2. Copy both `artifacts/*.bin` files into `website/docs/public/ask-rspress/` and `src/search.ts` into this folder from the same revision. The weights depend on the tokenizer and binary layout.
3. Build the site and run `npm run verify:site -- /path/to/rspress/website` from the training repository to check the files and routes. Try both languages, a technical identifier such as `Rspack`, and an unrelated question. In the network panel, check that only one model loads per language and that blocking the download leaves keyword search usable.

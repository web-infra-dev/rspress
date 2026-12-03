<picture>
  <img alt="Rspress Banner" src="https://assets.rspack.rs/rspress/rspress-banner.png">
</picture>

# Rspress

A fast Rsbuild-based static site generator.

<p>
  <a href="https://discord.gg/mkVw5zPAtf"><img src="https://img.shields.io/badge/chat-discord-blue?logo=discord&colorA=564341&colorB=EDED91" alt="discord channel" /></a>
  <a href="https://npmjs.com/package/@rspress/core?activeTab=readme"><img src="https://img.shields.io/npm/v/@rspress/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>
  <a href="https://npmcharts.com/compare/@rspress/core?minimal=true"><img src="https://img.shields.io/npm/dm/@rspress/core.svg?style=flat-square&colorA=564341&colorB=EDED91" alt="downloads" /></a>
  <a href="https://github.com/web-infra-dev/rspress/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/@rspress/core?style=flat-square&colorA=564341&colorB=EDED91" alt="license" /></a>
  <a href="https://deepwiki.com/web-infra-dev/rspress"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki" /></a>
  <a href="https://midscenejs.com"><img src="https://badge.midscenejs.com/by-midscene" alt="E2E by Midscene.js" /></a>
</p>

## 🔥 Features

- **[Fast builds](https://rspress.rs/guide/start/introduction)**: Built on Rsbuild and the Rust-powered Rspack bundler for fast dev server startup and production builds.
- **[MDX support](https://rspress.rs/guide/use-mdx/components)**: Use React components in Markdown to add interactive examples and demos.
- **[Built-in full-text search](https://rspress.rs/guide/advanced/custom-search)**: Rspress generates a search index at build time, with no external service required.
- **[AI-friendly Markdown output](https://rspress.rs/guide/basic/ssg-md)**: Enable SSG-MD to generate Markdown for each page, plus `llms.txt` and `llms-full.txt`.
- **[Static site generation](https://rspress.rs/guide/basic/ssg)**: Build your site into static HTML that you can deploy to any static host.
- **[Automatic navigation](https://rspress.rs/guide/basic/auto-nav-sidebar)**: Generate the navbar and sidebar with `_nav.json` and `_meta.json` files alongside your docs.
- **[Internationalization](https://rspress.rs/guide/basic/i18n) and [versioning](https://rspress.rs/guide/basic/multi-version)**: Publish docs in multiple languages and keep older versions available.
- **[Flexible customization](https://rspress.rs/guide/basic/custom-theme)**: Customize the default theme and extend the build with plugins.

## 📚 Getting started

Go to the [Quick start](https://rspress.rs/guide/start/getting-started.html) to get started.

## 🦀 Rstack

Rspress is part of Rstack, the fast, unified JavaScript toolchain for developers and agents.

| Name                                                  | Description              | Version                                                                                                                                                                          |
| ----------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Rspack](https://github.com/web-infra-dev/rspack)     | Bundler                  | <a href="https://npmjs.com/package/@rspack/core"><img src="https://img.shields.io/npm/v/@rspack/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>     |
| [Rsbuild](https://github.com/web-infra-dev/rsbuild)   | Build tool               | <a href="https://npmjs.com/package/@rsbuild/core"><img src="https://img.shields.io/npm/v/@rsbuild/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>   |
| [Rslib](https://github.com/web-infra-dev/rslib)       | Library development tool | <a href="https://npmjs.com/package/@rslib/core"><img src="https://img.shields.io/npm/v/@rslib/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>       |
| [Rspress](https://github.com/web-infra-dev/rspress)   | Static site generator    | <a href="https://npmjs.com/package/@rspress/core"><img src="https://img.shields.io/npm/v/@rspress/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>   |
| [Rsdoctor](https://github.com/web-infra-dev/rsdoctor) | Build analyzer           | <a href="https://npmjs.com/package/@rsdoctor/core"><img src="https://img.shields.io/npm/v/@rsdoctor/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a> |
| [Rstest](https://github.com/web-infra-dev/rstest)     | Testing framework        | <a href="https://npmjs.com/package/@rstest/core"><img src="https://img.shields.io/npm/v/@rstest/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>     |
| [Rslint](https://github.com/web-infra-dev/rslint)     | Linter                   | <a href="https://npmjs.com/package/@rslint/core"><img src="https://img.shields.io/npm/v/@rslint/core?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>     |
| [Rstack CLI](https://github.com/rstackjs/rstack-cli)  | Unified CLI              | <a href="https://npmjs.com/package/rstack"><img src="https://img.shields.io/npm/v/rstack?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" /></a>                 |

## 🤝 Contribution

Please read the [contributing guide](./CONTRIBUTING.md) and let's build Rspress together.

If you have any questions, you can open an issue or go to [Discord](https://discord.com/invite/Cq6HweJM26) to communicate with us.

### Contributors

<a href="https://github.com/web-infra-dev/rspress/graphs/contributors" target="_blank">
  <img src="https://contrib.rocks/image?repo=web-infra-dev/rspress&columns=24">
</a>

### Code of conduct

This repo has adopted the ByteDance Open Source Code of Conduct. Please check [Code of Conduct](./CODE_OF_CONDUCT.md) for more details.

## 🧑‍💻 Community

Come and chat with us on [Discord](https://discord.gg/XsaKEEk4mW)! The Rstack team and users are active there, and we're always looking for contributions.

## 🌟 Quality

Rspress uses [Web Infra QoS](https://web-infra-qos.pages.dev/?product=rspress) to observe the trend of key metrics, such as bundle size, compile speed and install size.

## 📖 License

Rspress is licensed under the [MIT License](./LICENSE).

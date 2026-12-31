# Experimental SWC Next Markdown parser

The normal MDX pipeline uses `@swc-next/parser` for JavaScript and JSX expressions. The optional Rust binding also handles Markdown structure. Build it from a workspace checkout with a Rust toolchain that supports edition 2024.

```sh
node packages/core/native/mdx/build.mjs
pnpm build
RSPRESS_SWC_MDX=1 pnpm --filter @rspress/docs run build
RSPRESS_SWC_MDX=1 pnpm test:unit swcMdx.test.ts
```

The local binding is excluded from the npm package. The flag enables it for MDX compilation (including SSG-MD) and page data extraction. User remark transforms keep their existing order and SSG-MD still skips user plugins.

The adapter converts a subset of SWC Next events into mdast and delegates isolated MDX blocks to the configured remark parser. Additional syntax extensions and unsupported constructs such as reference links, images and inline JSX use micromark for the document. Both routes use SWC Next for embedded JavaScript. Plain `.md` files keep Markdown semantics.

Before enabling the binding by default, validate more GFM and custom syntax fixtures, diagnostics and source locations, then provide prebuilt binaries for supported platforms.

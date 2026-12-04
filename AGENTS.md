# Repository guidelines

## Project structure & module organization

- Monorepo via `pnpm` workspaces.
- Packages: `packages/core` (CLI + `@rspress/core`, including the default theme in `src/theme`), `packages/shared` (shared types and utilities), `packages/plugin-*` (Official plugins), `packages/create-rspress` (project generator).
- Tests: unit tests are generally colocated with their source files; `packages/core/tests` contains CLI integration tests, and `e2e/` contains end-to-end tests. Website examples are in `website/`.
- Key config: `rstack.config.mts`, `rstest.e2e.config.mts`, `pnpm-workspace.yaml`.

## Build, test, and development commands

- Install: `pnpm install` (use the Node version in `.nvmrc` and the pnpm version in `package.json#packageManager`).
- Build: `pnpm build` (all) and `pnpm build:website`.
- Watch dev: run `pnpm dev` in the package directory, or `pnpm dev:website` at the repository root for the documentation site.
- Checks: `pnpm check` (lint, type-check, and formatting) and `pnpm check-spell`; lint only: `pnpm lint`; auto-format: `pnpm format`.
- Tests: `pnpm test`; targeted: `pnpm test:unit` or `pnpm test:e2e`; update unit test snapshots: `pnpm test:unit --update`.

## Coding style & naming conventions

- TypeScript + ESM; spaces; single quotes.
- Rstack CLI is the canonical linter and formatter; it formats code, MD/CSS/JSON, and `package.json`.
- Filenames: `camelCase` or `PascalCase`.

## Testing guidelines

- Unit: `rstest`; E2E: `@rstest/playwright`.
- Naming: `*.test.ts`/`*.test.tsx`; snapshots in `__snapshots__/`.
- Placement: colocate unit tests with their source files. Use `packages/core/tests` for CLI integration tests and `e2e/` for end-to-end tests.

## Commit & pull request guidelines

- Conventional Commits (e.g., `feat(plugin-algolia): ...`); keep commits focused; run checks + tests.
- User-facing changes should include description, linked issues, and doc/example updates when needed.

### PR title format

PR titles must follow Conventional Commits format: `type(scope): description`

- **type**: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, etc.
- **scope**: Package name or functional module for easy navigation and filtering. Examples:
  - `ssg-md` - SSG-MD related features
  - `theme` - General theme changes
  - `theme/Nav`, `theme/Sidebar`, `theme/CodeBlockRuntime` - Specific theme components
  - `core` - Core functionality
  - `deps` - Dependency updates
  - `e2e` - E2E tests
  - `plugin-algolia`, `plugin-llms`, etc. - Specific plugins
- **description**: Clear, concise description of the change

Examples:

- `feat(ssg-md): support Overview and HomeLayout`
- `fix(theme/Nav): render empty nav items correctly`
- `docs: upgrade llms.txt and ssg-md`
- `chore(deps): update dependency react-router-dom to ^7.11.0`

## Architecture overview

- `packages/core` (`@rspress/core`): CLI `rspress build/dev/preview`, config via `rspress.config.ts` using `defineConfig`; programmatic `import { defineConfig, build, dev } from '@rspress/core'`.
- `packages/core/src/theme` (`@rspress/core/theme`): Default theme with components and layouts.
- `packages/plugin-*` (`@rspress/plugin-*`): Official plugins like `plugin-algolia` (search), `plugin-llms` (LLM optimization), `plugin-typedoc` (API docs), etc.
- `packages/create-rspress` (`create-rspress`): scaffold new projects/templates with `pnpm dlx create-rspress` (or `npx create-rspress`).

## Documentation standards

- When documenting individual options, list the type and default before the description: `- **Type**: …` then `- **Default**: …` in English, and `- **类型**：…` then `- **默认值**：…` in Chinese. Use a TypeScript code block for multiline types or values. Mark required options as required instead of assigning a default.
- Heading case: Run `pnpm format` to format Markdown/MDX heading case before committing documentation changes.

## Security & configuration tips

- Do not commit build artifacts (`dist/`, `compiled/`).
- Package builds use pnpm in dependency order with up to three concurrent builds. After `pnpm build`, CI builds the website with `pnpm --filter @rspress/docs run build` to reuse package outputs.

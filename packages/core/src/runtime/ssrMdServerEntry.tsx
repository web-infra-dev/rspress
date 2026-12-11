import { ThemeContext } from '@rspress/core/runtime';
import { type Unhead, UnheadProvider } from '@unhead/react/server';
import { renderToMarkdownString } from 'react-render-to-markdown';
import { StaticRouterProvider } from 'virtual-react-router-server';
import { createServerRouter } from './createServerRouter';

const DEFAULT_THEME = 'light';

export async function render(
  routePath: string,
  head: Unhead,
): Promise<{ appMd: string }> {
  let renderError: unknown;
  let hasRenderError = false;
  const { router, context } = await createServerRouter(routePath, {
    onRenderError: error => {
      if (hasRenderError) {
        return;
      }
      hasRenderError = true;
      renderError = error;
    },
  });

  const appMd = await renderToMarkdownString(
    <ThemeContext.Provider value={{ theme: DEFAULT_THEME }}>
      <UnheadProvider value={head}>
        <StaticRouterProvider
          router={router}
          context={context}
          hydrate={false}
        />
      </UnheadProvider>
    </ThemeContext.Provider>,
  );

  // The route error boundary renders an error page instead of throwing, so the
  // failure has to be rethrown here. Otherwise the error page is emitted as the
  // Markdown of this route and the build still succeeds.
  if (hasRenderError) {
    throw renderError instanceof Error
      ? renderError
      : new Error(`Failed to render ${routePath}: ${String(renderError)}`);
  }

  return {
    appMd,
  };
}

export { routes } from 'virtual-routes';

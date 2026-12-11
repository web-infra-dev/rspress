import { expect, test } from '@e2e/test';
import { runBuildCommand } from '../../utils/runCommands';

test('fails the build when a page errors while rendering Markdown', async () => {
  const appDir = import.meta.dirname;
  await expect(runBuildCommand(appDir)).rejects.toBeInstanceOf(Error);
});

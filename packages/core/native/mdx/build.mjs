import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';

const cwd = import.meta.dirname;
execFileSync(
  'cargo',
  ['build', '--locked', '--release', '--target-dir', 'target'],
  { cwd, stdio: 'inherit' },
);
const binary = {
  darwin: 'librspress_mdx.dylib',
  linux: 'librspress_mdx.so',
  win32: 'rspress_mdx.dll',
}[process.platform];
copyFileSync(`${cwd}/target/release/${binary}`, `${cwd}/parser.node`);

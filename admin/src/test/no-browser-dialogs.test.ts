import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { resolve } from 'node:path';

const workingDirectory = process.cwd();
const sourceRoot = resolve(
  workingDirectory,
  workingDirectory.endsWith(`${process.platform === 'win32' ? '\\' : '/'}admin`)
    ? 'src'
    : 'admin/src',
);
const listFiles = (path: string): string[] => readdirSync(path).flatMap((name) => {
  const fullPath = join(path, name);
  return statSync(fullPath).isDirectory() ? listFiles(fullPath) : [fullPath];
});

it('contains no browser dialogs in admin source', () => {
  const badCalls = new RegExp(`(?:window\\.)?(?:${['prompt', 'confirm', 'alert'].join('|')})\\s*\\(`);
  const badWindowCalls = new RegExp(`window\\.(?:${['prompt', 'confirm', 'alert'].join('|')})`);
  const violations = listFiles(sourceRoot)
    .filter((path) => !relative(sourceRoot, path).includes('no-browser-dialogs.test'))
    .filter((path) => /\.[jt]sx?$/.test(path))
    .filter((path) => badCalls.test(readFileSync(path, 'utf8')) || badWindowCalls.test(readFileSync(path, 'utf8')));
  expect(violations).toEqual([]);
});

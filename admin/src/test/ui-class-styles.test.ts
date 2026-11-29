import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const componentRoot = resolve(process.cwd(), 'src/components');
const styleRoot = resolve(process.cwd(), 'src/styles');
const sourceFiles = [
  join(componentRoot, 'RuleDesignerScreen.tsx'),
  join(componentRoot, 'MailFlowScreen.tsx'),
  join(componentRoot, 'AliasesScreen.tsx'),
  join(componentRoot, 'MailboxAliasesSection.tsx'),
  join(componentRoot, 'rules'),
];
// Structural wrapper shared with other screens; it has no visual styling contract.
const allowedExceptions = ['header-titles'];

const collectFiles = (path: string): string[] => {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).flatMap((name) => collectFiles(join(path, name)));
};

it('defines every class token used by the Rule Designer and Aliases UI', () => {
  const styleFiles = readdirSync(styleRoot)
    .filter((name) => name.endsWith('.css'))
    .map((name) => readFileSync(join(styleRoot, name), 'utf8'));
  const definedClasses = new Set(
    styleFiles.flatMap((css) => [...css.matchAll(/\.([a-zA-Z_][\w-]*)/g)])
      .map((match) => match[1]),
  );
  const usedClasses = new Set<string>();

  for (const path of sourceFiles.flatMap(collectFiles)) {
    if (!/\.[jt]sx?$/.test(path)) continue;
    const source = readFileSync(path, 'utf8');
    const classNamePattern = /className\s*=\s*(?:["']([^"']*)["']|\{\s*`([^`]*)`\s*\})/g;
    for (const match of source.matchAll(classNamePattern)) {
      const literal = match[1] ?? match[2] ?? '';
      for (const token of literal.match(/[a-zA-Z_][\w-]*/g) ?? []) {
        usedClasses.add(token);
      }
    }
  }

  const missing = [...usedClasses]
    .filter((name) => !definedClasses.has(name) && !allowedExceptions.includes(name))
    .sort();
  expect(missing).toEqual([]);
});

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const targetFiles = [
  '../components/RuleDesignerScreen.tsx',
  '../components/rules/',
  '../components/MailFlowScreen.tsx',
  '../components/AliasesScreen.tsx',
  '../components/MailboxAliasesSection.tsx',
];

it('uses no hard-coded colors in rule and alias UI', () => {
  const colorLiteral = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;
  const files = targetFiles.flatMap((path) => {
    const fullPath = fileURLToPath(new URL(path, import.meta.url));
    if (!statSync(fullPath).isDirectory()) return [fullPath];
    return readdirSync(fullPath).map((name) => join(fullPath, name));
  });
  for (const file of files) {
    if (!/\.[jt]sx?$/.test(file)) continue;
    expect(readFileSync(file, 'utf8')).not.toMatch(colorLiteral);
  }
});

import { describe, expect, it } from 'vitest';

const sources = import.meta.glob(['../*.{ts,tsx,js,jsx}', '../components/**/*.{ts,tsx,js,jsx}'], {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

describe('browser dialog guard', () => {
it('contains no browser prompt, confirm, or alert calls in webmail source', () => {
  const forbidden = new RegExp(`(?:window\\s*\\.\\s*)?\\b(?:${['prompt', 'confirm', 'alert'].join('|')})\\s*\\(`);
  const violations = Object.entries(sources)
    .filter(([, source]) => forbidden.test(source))
    .map(([path]) => path);
  expect(violations).toEqual([]);
});
});

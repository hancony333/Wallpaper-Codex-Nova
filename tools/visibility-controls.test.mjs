import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../client/injected.js', import.meta.url), 'utf8');

test('splash skip button is hidden while the splash remains dismissible by keyboard', () => {
  assert.match(source, /\.skip \{[^}]*display:none !important/s);
  assert.match(source, /root\.querySelector\('\.skip'\)\.addEventListener\('click', skip\)/);
  assert.match(source, /if \(event\.key !== 'Escape'\) return/);
});

test('floating settings gear is hidden while the keyboard shortcut remains available', () => {
  assert.match(source, /\.gear \{[^}]*display:none !important/s);
  assert.match(source, /event\.ctrlKey && event\.altKey && event\.key\.toLowerCase\(\) === 'z'/);
  assert.match(source, /\$\('#veil'\)\.classList\.toggle\('open'\)/);
});

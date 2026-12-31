import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const injected = await readFile(new URL('client/injected.js', root), 'utf8');
const installer = await readFile(new URL('tools/install-windows.ps1', root), 'utf8');
const vbs = await readFile(new URL('tools/launch-hidden.vbs', root), 'utf8');

test('splash and welcome voice are off by default, including existing saved preferences on first upgrade', () => {
  assert.match(injected, /splashDefaultOffMigrationV1/);
  assert.match(injected, /setPref\('launchSplashEnabled', false\)/);
  assert.match(injected, /introEnabled: await getPref\('launchSplashEnabled', false\)/);
  assert.match(injected, /if \(preferences\.introEnabled\) intro = await createIntro\(preferences\)/);
});

test('user can still re-enable splash and voice through settings', () => {
  assert.match(injected, /Hiện màn hình chờ khi mở Codex/);
  assert.match(injected, /save\('launchSplashEnabled', event\.target\.checked\)/);
  assert.match(injected, /save\('voiceEnabled', event\.target\.checked\)/);
});

test('Perlica Nova brand wordmark is removed from visible UI', () => {
  assert.doesNotMatch(injected, /PERLICA NOVA|<h2>Perlica Nova<\/h2>/);
  assert.match(injected, /aria-label="Codex welcome screen"/);
  assert.match(injected, /<h2>Cài đặt Codex<\/h2>/);
});

test('desktop Codex shortcut uses hidden Windows Script Host instead of a visible console', () => {
  assert.match(installer, /tools\\launch-hidden\.vbs/);
  assert.match(installer, /System32\\wscript\.exe/);
  assert.match(installer, /\$shortcut\.TargetPath = \$wscriptExe/);
  assert.match(vbs, /shell\.Run command, 0, False/);
  assert.match(vbs, /-WindowStyle Hidden/);
});

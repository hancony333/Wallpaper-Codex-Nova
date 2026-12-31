import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const installer = await readFile(new URL('tools/install-windows.ps1', root), 'utf8');
const launcher = await readFile(new URL('tools/launch.ps1', root), 'utf8');
const batch = await readFile(new URL('Instalar-Codex-Perlica-Nova.bat', root), 'utf8');
const readme = await readFile(new URL('README.md', root), 'utf8');

 test('installer creates exactly one custom Codex desktop shortcut', () => {
  assert.match(installer, /\$shortcutPath = Join-Path \$desktop 'Codex\.lnk'/);
  assert.match(installer, /\$shortcut\.TargetPath = \$wscriptExe/);
  assert.match(installer, /\$shortcut\.Arguments = \$arguments/);
  assert.doesNotMatch(installer, /Set-NovaShortcut/);
  assert.doesNotMatch(installer, /\$quietArguments|Set-NovaShortcut/);
});

test('installer removes only old shortcuts pointing to this Nova installation', () => {
  assert.match(installer, /\$isOldNovaShortcut/);
  assert.match(installer, /recognizedNovaPath/);
  assert.match(installer, /Get-CimInstance Win32_Process/);
  assert.match(installer, /resident\\\.ps1/);
  assert.match(installer, /Remove-Item -LiteralPath \$legacyPath -Force/);
  assert.match(installer, /Codex-original\.lnk/);
});

test('unified shortcut directly invokes the launch flow that creates a session and bridge', () => {
  assert.match(installer, /tools\\launch\.ps1/);
  assert.match(launcher, /\[guid\]::NewGuid\(\)\.ToString\('N'\)/);
  assert.match(launcher, /\$bridgeScript, "\$port", "\$ownerPid", \$launchSession/);
});

test('there is no separate quiet companion startup path', () => {
  assert.doesNotMatch(installer, /\$quietLauncher|Set-NovaShortcut/);
  assert.doesNotMatch(batch, /khay he thong|chua phat loi chao/i);
  assert.match(batch, /Chi con mot shortcut Codex/);
});

test('installer and docs describe one combined app entry point', () => {
  assert.match(installer, /một lối mở duy nhất/i);
  assert.match(readme, /một shortcut duy nhất/i);
  assert.match(readme, /Bấm shortcut `Codex`/i);
});

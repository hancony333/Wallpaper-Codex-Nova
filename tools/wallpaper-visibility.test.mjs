import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../client/injected.js', import.meta.url), 'utf8');

test('the background visibility slider communicates that higher values are clearer and brighter', () => {
  assert.match(source, /Độ hiển thị nền \(càng cao càng rõ và sáng\) <input id="opacity" type="range" min="0" max="100" value="78">/);
  assert.doesNotMatch(source, /id="brightness"/);
});

test('background visibility preference is persisted and restored locally', () => {
  assert.match(source, /opacity: await getPref\('opacity', 78\)/);
  assert.match(source, /await save\('opacity', value\)/);
  assert.match(source, /\$\('#opacity'\)\.value = String\(preferences\.opacity\)/);
});

test('higher visibility reveals more media and reduces the dark overlay', () => {
  assert.match(source, /function applyWallpaperVisibility\(value = preferences\.opacity\)/);
  assert.match(source, /host\.style\.setProperty\('--wallpaper-opacity', String\(level\)\)/);
  assert.match(source, /host\.style\.setProperty\('--wallpaper-shade-strong', \(dim \* 0\.4\)\.toFixed\(3\)\)/);
  assert.match(source, /host\.style\.setProperty\('--wallpaper-shade-soft', \(dim \* 0\.58\)\.toFixed\(3\)\)/);
  assert.match(source, /applyWallpaperVisibility\(value\)/);
});

test('the visibility control updates both video and image media through one CSS variable', () => {
  assert.match(source, /\.backdrop video,\.backdrop img \{[^}]*opacity:var\(--wallpaper-opacity,\.78\)/s);
});

test('the former independent brightness filter is removed to avoid confusing duplicate controls', () => {
  assert.doesNotMatch(source, /wallpaper-brightness|brightness: await getPref|id="brightness"/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../client/injected.js', import.meta.url), 'utf8');

test('settings replace the old logo picker with an opening-video picker', () => {
  assert.match(source, /<h3>Video mở đầu<\/h3>/);
  assert.match(source, /id=\"intro-video-files\" type=\"file\" accept=\"video\//);
  assert.match(source, /id=\"intro-video-list\"/);
  assert.doesNotMatch(source, /Chọn ảnh logo|logo-file|logo-remove/);
});

test('opening video has its own preference, separate from wallpaper mode', () => {
  assert.match(source, /introVideoId: await getPref\('introVideoId', null\)/);
  assert.match(source, /await save\('introVideoId', record.id\)/);
  assert.match(source, /record.kind === 'intro-video'/);
});

test('launch splash plays the selected dedicated opening video fullscreen', () => {
  assert.match(source, /const record = prefs.introVideoId \? await getMedia\(prefs.introVideoId\) : null/);
  assert.match(source, /video.src = url/);
  assert.match(source, /video.style.display = 'block'/);
  assert.match(source, /video.play\(\)/);
});

test('opening-video library supports choosing and deleting media', () => {
  assert.match(source, /async function renderIntroVideoList\(\)/);
  assert.match(source, /button\('Chọn', 'tiny'/);
  assert.match(source, /button\('Xóa', 'tiny red'/);
  assert.match(source, /addFiles\(files, 'intro-video'\)/);
});

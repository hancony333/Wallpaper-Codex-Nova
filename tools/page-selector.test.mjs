import test from 'node:test';
import assert from 'node:assert/strict';
import { selectPrimaryPage } from '../src/page-selector.mjs';

const page = (id, innerWidth, innerHeight, extra = {}) => ({
  target: { id },
  metrics: { innerWidth, innerHeight, visibilityState: 'visible', focused: false, ...extra }
});

test('chooses the largest visible Codex renderer instead of a narrow auxiliary page', () => {
  const narrow = page('aux', 634, 929, { focused: true });
  const main = page('main', 1016, 890);
  assert.equal(selectPrimaryPage([narrow, main]).target.id, 'main');
});

test('prefers visible renderers over hidden renderers', () => {
  const hiddenLarge = page('hidden', 1800, 1000, { visibilityState: 'hidden', focused: true });
  const visible = page('visible', 1280, 800);
  assert.equal(selectPrimaryPage([hiddenLarge, visible]).target.id, 'visible');
});

test('uses focus as a tie-breaker when renderer sizes match', () => {
  const background = page('background', 1280, 800);
  const focused = page('focused', 1280, 800, { focused: true });
  assert.equal(selectPrimaryPage([background, focused]).target.id, 'focused');
});

test('returns null when no target has a usable viewport', () => {
  assert.equal(selectPrimaryPage([page('tiny', 200, 120)]), null);
  assert.equal(selectPrimaryPage([]), null);
});
